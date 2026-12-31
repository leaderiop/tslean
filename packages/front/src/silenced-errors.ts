import type { SourceSpan, TsirProgram } from "@ts-lean/tsir"
import type { LateRefusal } from "./diagnostics.ts"
import type { DeclarationOutcome } from "./lower/module.ts"
import { hasModifier, isFunctionLike, isModule, isWrapper } from "./lower/syntax-shape.ts"
import type { LoadedProject, SilencedError } from "./project.ts"
import { relativeToRoot } from "./span.ts"
import { CheckerPanicError, SyntaxKind, certain, type CheckerAdapter, type Node, type SourceFile, type TypeFact, type TypeRef } from "./tsapi.ts"

/* What a comment silences (T-P6-762). Under `@ts-ignore` or `@ts-expect-error` a value can have another type than its place, and all that is
 * said of the program rests on the types: `"ab".padEnd(b)` with a bigint throws, and `padEnd` of a number does not. TypeScript is the judge of
 * this, asked without the comments (`project.ts`). */

/** The errors after which every value still has the type that the checker gives it. Each was run in Node (`silenced-type-errors.test.ts`). An error
 * whose number is not here refuses. That a read through a value that may be `null` or `undefined` is refused (2532, 18047, 18048) rests on this
 * pass alone: the lowering reads `undefined` there, and JavaScript throws (`absent-receivers.test.ts`). */
export const HARMLESS: ReadonlyMap<number, string> = new Map([
  // `===`, `!==` or a `case` of two types that the checker finds without overlap. It gives a boolean all the same, and the model compares the
  // values. They can be equal: the checker keeps `xs.length` as 0 after a `push`. Where they are, the operand is `never` for the checker, and a
  // use of a `never` is refused (TSL-E116, TSL-E213, TSL-E313). `==` is refused itself (TSL-E200).
  [2367, "a comparison of two types without overlap"],
  [2678, "a `case` of a type without overlap with what is switched on"],
  // A name that nothing reads.
  [6133, "a name that is not read"],
  [6138, "a property that is not read"],
  [6192, "an import of which nothing is read"],
  [6196, "a type that is not used"],
  [6198, "a pattern of which nothing is read"],
  [6199, "variables that are not read"],
  // Code that is there for no run, and a label that no jump names.
  [7027, "code that no run reaches"],
  [7028, "a label that nothing jumps to"],
  // The package is there and Node loads it. All that comes from it is `any`, which is refused where it is used (TSL-E100, TSL-E213).
  [7016, "a package without types"],
])

/** The error of a call that no signature takes: of an argument (2345), or of all overloads (2769). */
const NO_SIGNATURE: ReadonlySet<number> = new Set([2345, 2769])
/** A type that everything fits, or that says nothing of the value. */
const SAYS_NOTHING: readonly TypeFact[] = ["any", "unknown", "error", "never", "typeParameter"]

interface Placed {
  readonly error: SilencedError
  readonly path: string
  /** The nodes around the error, from the file inwards. */
  readonly around: readonly Node[]
}

type View = Node & {
  readonly expression?: Node
  readonly arguments?: readonly Node[]
  readonly body?: Node
  readonly initializer?: Node
  readonly name?: Node
  readonly parameters?: readonly (Node & { readonly name: Node; readonly questionToken?: unknown; readonly initializer?: Node; readonly dotDotDotToken?: unknown })[]
}

/** The declarations that an error of TypeScript under a comment refuses (`TSL-E254`).
 *
 * An error inside of a function that is declared at the top of its file, or that is the value of a constant there, refuses that declaration, and
 * who uses it is refused after it (`TSL-E217`). Any other error stands where others take a type from, or in code that runs when the file is
 * loaded: a type, a class, a signature without a body, the value of a constant, a statement, an import. It refuses the functions and the
 * constants of the file and of each file that reaches it ({@link reachingFiles}). A type alone claims nothing. */
export function silencedErrorRefusals(project: LoadedProject, program: TsirProgram, outcomes: readonly DeclarationOutcome[], repoRoot: string): readonly LateRefusal[] {
  const harmful = project.silenced.filter(({ code }) => !HARMLESS.has(code)).map((error): Placed => ({ error, path: relativeToRoot(error.file.fileName, repoRoot)!, around: nodesAround(error.file, error.pos) }))
  if (harmful.length === 0) return []
  const holders = [
    ...program.modules.flatMap((module) => [...module.functions, ...module.constants].map(({ id, span }) => ({ decl: String(id), module: module.path, span }))),
    ...outcomes.flatMap(({ decl, status, span }) => (status === "extracted" && span !== undefined ? [{ decl, module: span.file, span }] : [])),
  ]
  const refused = new Map<string, LateRefusal>()
  const refuse = (decl: string, { error, path }: Placed, where: string): void => {
    if (refused.has(decl)) return
    const { line, character } = error.file.getLineAndCharacterOfPosition(error.pos)
    const span = { file: path, start: error.pos, end: error.end, line: line + 1, column: character + 1 }
    refused.set(decl, { decl, code: "TSL-E254", message: `TS${error.code} at ${path}:${line + 1}: ${error.message}${where}`, span })
  }
  for (const placed of harmful) {
    const { path, around, error } = placed
    const holds = (span: SourceSpan | undefined): boolean => span !== undefined && span.file === path && span.start <= error.pos && error.end <= span.end
    // A function that the lowering has no answer for would be missed here, so its error counts as one of the file.
    if (isInFunction(around) && outcomes.some(({ span }) => holds(span))) {
      const isAlone = harmful.every((other) => other === placed || other.path !== path || topOf(other) !== topOf(placed))
      if (isAlone && surelyFits(project.adapter, error, around)) continue
      for (const { decl, span } of holders) if (holds(span)) refuse(decl, placed, "")
      continue
    }
    const files = reachingFiles(project, error.file, repoRoot)
    for (const { decl, module } of holders) if (files === undefined || files.has(module)) refuse(decl, placed, module === path ? ". Others take a type from there, or it runs when the file is loaded" : ", in a file that this one gets its types or values from")
  }
  return [...refused.values()]
}

const topOf = ({ around }: Placed): Node | undefined => around[1]

function nodesAround(file: SourceFile, pos: number): readonly Node[] {
  const around: Node[] = []
  for (let at: Node | undefined = file; at !== undefined; at = at.forEachChild((child) => (child.pos <= pos && pos < child.end ? child : undefined))) around.push(at)
  return around
}

/** Whether the error is of one function alone: of a function declaration with a body, or of the function that is the value of a variable at the
 * top. One in a function that runs at once, or in a member of a class or an object, is not. */
function isInFunction(around: readonly Node[]): boolean {
  const top = around[1] as View | undefined
  if (top?.kind === SyntaxKind.FunctionDeclaration) return top.body !== undefined
  if (top?.kind !== SyntaxKind.VariableStatement) return false
  const at = around.findIndex(({ kind }) => kind === SyntaxKind.VariableDeclaration)
  if (at < 0) return false
  let value = at + 1
  if (around[value] !== (around[at] as View).initializer) return false
  while (around[value] !== undefined && isWrapper(around[value]!)) value++
  return around[value] !== undefined && isFunctionLike(around[value]!)
}

/** Whether every file can see what a file declares: one that is no module shares its names with all, and `declare global` and
 * `declare module "./c.ts"` change what stands in another file, which need not import this one. */
const isSeenByAll = (file: SourceFile): boolean => !isModule(file) || file.statements.some((statement) => statement.kind === SyntaxKind.ModuleDeclaration && hasModifier(statement, SyntaxKind.DeclareKeyword))

/** `file` and the files that reach it, by any import that names a file, over any number of files: `import`, `export … from`, `export *`,
 * `import type`, the type `import("…")`, `import()` and `require`. A type goes the same way through a file that does not write it. An import whose
 * file the checker does not name may be of any. `undefined` where one of them is seen by all: then it is every file of the project. */
function reachingFiles(project: LoadedProject, file: SourceFile, repoRoot: string): ReadonlySet<string> | undefined {
  const reached = new Set([file])
  const imported = new Map(project.sourceFiles.map((one) => [one, project.importsOf(one.fileName)] as const))
  for (let before = 0; before < reached.size; ) {
    before = reached.size
    const names = new Set([...reached].map(({ fileName }) => fileName))
    for (const [from, imports] of imported) if (imports.some(({ target, unnamed }) => unnamed !== undefined || (target !== undefined && target.split(", ").some((path) => names.has(path))))) reached.add(from)
  }
  return [...reached].some(isSeenByAll) ? undefined : new Set([...reached].map(({ fileName }) => relativeToRoot(fileName, repoRoot) ?? fileName))
}

/** {@link fitsImplementation}, and no where the checker panics on one of its questions: the declaration is refused, and the project goes on. */
function surelyFits(adapter: CheckerAdapter, error: SilencedError, around: readonly Node[]): boolean {
  try {
    return fitsImplementation(adapter, error, around)
  } catch (panic) {
    if (!(panic instanceof CheckerPanicError)) throw panic
    return false
  }
}

/** Whether the error is only that a call fits no overload of a function, and it fits the function itself. The signature of the implementation is
 * not visible outside, so TypeScript refuses `diff(a, b)` with a value that one overload takes and one that another does. What cannot be decided
 * does not fit. The error has to be of this call, not of one in an argument: it stands at the callee or is as long as one argument. */
function fitsImplementation(adapter: CheckerAdapter, error: SilencedError, around: readonly Node[]): boolean {
  if (!NO_SIGNATURE.has(error.code)) return false
  const isPlace = (node: Node): boolean => node.getStart(error.file) === error.pos && node.end === error.end
  const call = around.findLast((node): node is View => node.kind === SyntaxKind.CallExpression && [(node as View).expression!, ...(node as View).arguments!].some(isPlace)) as View | undefined
  if (call?.expression?.kind !== SyntaxKind.Identifier) return false
  const symbol = certain(() => adapter.symbolAt(call.expression!))
  if (symbol === undefined) return false
  const declarations = certain(() => adapter.declarationsOf(adapter.canonicalSymbol(symbol))) as readonly View[]
  if (declarations.length < 2 || declarations.some((one) => one.kind !== SyntaxKind.FunctionDeclaration || certain(() => adapter.sourceFileOf(one))?.isDeclarationFile !== false)) return false
  const [running, ...more] = declarations.filter(({ body }) => body !== undefined)
  if (running === undefined || more.length > 0) return false
  const parameters = running.parameters!
  const given = call.arguments!
  if (parameters.some(({ dotDotDotToken }) => dotDotDotToken !== undefined) || given.some(({ kind }) => kind === SyntaxKind.SpreadElement) || given.length > parameters.length) return false
  if (parameters.slice(given.length).some(({ questionToken, initializer }) => questionToken === undefined && initializer === undefined)) return false
  const signature = certain(() => adapter.signatureOfDeclaration(running))
  if (signature === undefined) return false
  const says = (type: TypeRef | undefined): type is TypeRef => type !== undefined && !SAYS_NOTHING.some((fact) => adapter.typeFacts(type).has(fact))
  const returned = certain(() => adapter.signatureShape(signature).returnType)
  const taken = certain(() => adapter.typeAt(call))
  if (!says(returned) || !says(taken) || adapter.typeId(returned) !== adapter.typeId(taken)) return false
  return given.every((argument, index) => {
    const type = certain(() => adapter.typeAt(argument))
    const parameter = certain(() => adapter.parameterType(signature, index))
    return says(type) && says(parameter) && certain(() => adapter.isAssignable(type, parameter)) === true
  })
}
