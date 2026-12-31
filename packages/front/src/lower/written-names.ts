import type { CheckerAdapter, Node, SourceFile } from "../tsapi.ts"
import { bindingKind, certain, SyntaxKind } from "../tsapi.ts"
import { spanOf } from "../span.ts"
import { children, isAssignmentTarget, outermost, placeOf, same, strip } from "./syntax-shape.ts"

/**
 * The names that a program writes although it declares them as constant (T-P6-682, EL-COMP-008 `TSL-E253`).
 *
 * TypeScript reports a write to a `const`, a function, a class or an import, and a comment can silence it. The name of a function or a class is a
 * variable in JavaScript, and so is each export of a file that is compiled to CommonJS. So a name is constant for its readers only where no write to
 * it stands anywhere in the program: in code that is refused, that nobody runs or that is not extracted too. The writes are read, not the errors.
 * A write through the object of a module (`import * as m`, `m.v = 2`) is not one to the name: an ES module throws at it, and what writes the exports of
 * a CommonJS file is judged with its module state (T-P6-609).
 */

interface View {
  readonly text?: string
  readonly expression?: Node
  readonly arguments?: readonly Node[]
  readonly operator?: SyntaxKind
}
const viewOf = (node: Node): View => node as unknown as View

interface Writes {
  /** The first write to each declaration that has one, by the place of the declaration. */
  readonly names: ReadonlyMap<string, Node>
  /** The first call of `eval` in a file. Its text can write each name that the call sees, and no error of TypeScript says it. */
  readonly evals: ReadonlyMap<string, Node>
}
const tables = new WeakMap<CheckerAdapter, Writes>()

function writesOf(adapter: CheckerAdapter, files: readonly SourceFile[]): Writes {
  const known = tables.get(adapter)
  if (known !== undefined) return known
  const names = new Map<string, Node>()
  const evals = new Map<string, Node>()
  const add = (name: Node): void => {
    // `({ name } = …)` names a key and a variable.
    const isShort = name.parent?.kind === SyntaxKind.ShorthandPropertyAssignment
    const symbol = certain(() => (isShort ? adapter.shorthandValueSymbol(name.parent!) : adapter.symbolAt(name)))
    for (const declaration of symbol === undefined ? [] : certain(() => adapter.declarationsOf(adapter.canonicalSymbol(symbol)))) {
      const place = placeOf(declaration)
      if (!names.has(place)) names.set(place, name)
    }
  }
  const visit = (node: Node, file: SourceFile): void => {
    if (node.kind === SyntaxKind.Identifier && isWritten(node)) add(node)
    if (isEval(node) && !evals.has(file.fileName)) evals.set(file.fileName, node)
    for (const child of children(node)) visit(child, file)
  }
  for (const file of files) if (!file.isDeclarationFile) visit(file, file)
  const writes = { names, evals }
  tables.set(adapter, writes)
  return writes
}

/** Whether `node` is written: `node = …`, `node += …`, `node++`, `[node] = …`, `({ node } = …)`, `for (node of …)`, `delete node`; through parentheses and casts. */
export function isWritten(node: Node): boolean {
  const at = outermost(node)
  const { parent } = at
  if (parent === undefined) return false
  // `({ node } = …)`. Of `({ x = node } = …)` too, for which `add` asks about `x`.
  if (parent.kind === SyntaxKind.ShorthandPropertyAssignment) return isAssignmentTarget(parent)
  const { operator } = viewOf(parent)
  return operator === SyntaxKind.PlusPlusToken || operator === SyntaxKind.MinusMinusToken || parent.kind === SyntaxKind.DeleteExpression || isAssignmentTarget(at)
}

/** `eval(…)`, also in parentheses or with a cast: the code runs where the call stands. By another name (`(0, eval)(…)`) it sees no name of the file. The
 * word itself decides (ECMA-262 §13.3.6.1), and strict code can give it to nothing else. Not one whose code only reads. */
function isEval(node: Node): boolean {
  if (node.kind !== SyntaxKind.CallExpression) return false
  const callee = strip(viewOf(node).expression!)
  const { text } = viewOf(callee)
  return callee.kind === SyntaxKind.Identifier && text === "eval" && CAN_WRITE.test(evalText(callee) ?? "=")
}

/** What a text needs to write a name of the file: an assignment, `++`, `--`, `delete`, or a parenthesis, for the head of a loop and for an `eval` that sees
 * the names of the file. A call can be hidden, in a template or in an `instanceof` with `Symbol.hasInstance`, and run another text: by such a call `eval`
 * is an indirect one, and `Function` never sees more, so that text has the global names alone. (A template is refused all the same.) Through what the text
 * only reads (`eval("module")`) something can be written afterwards: that is no write to a name, and the state of the module judges it (`inertEvalCall`). */
const CAN_WRITE = /[=(`]|\+\+|--|\bdelete\b/

/** The code of `callee("…")`, a literal in printable ASCII; `undefined` for any other. */
function evalText(callee: Node): string | undefined {
  const at = outermost(callee)
  const call = at.parent
  const args = call?.kind === SyntaxKind.CallExpression && same(viewOf(call).expression!, at) ? viewOf(call).arguments! : []
  const code = args.length === 1 ? args[0]! : undefined
  if (code?.kind !== SyntaxKind.StringLiteral && code?.kind !== SyntaxKind.NoSubstitutionTemplateLiteral) return undefined
  const { text } = viewOf(code)
  return text !== undefined && /^[\x20-\x7e]*$/.test(text) ? text : undefined
}

/** `eval("…")` whose literal code has no call, no block, no template and names nothing: what it only reads it still hands out, an object of the
 * program, `module` or `require` (T-P6-609). An escape could spell a name, so a text that has one is not judged. */
export function inertEvalCall(callee: Node): boolean {
  const text = outermost(callee) === callee ? evalText(callee) : undefined
  return text !== undefined && !/[\\/=()[\]`{};$#]/.test(text) && !/\b(?!(?:true|false|null|typeof|void)\b)[A-Za-z_]/.test(text.replace(/"[^"]*"|'[^']*'/g, "0"))
}

/** Where the program writes the name of `declaration`, which the source declares as constant; in words. */
export function writtenAt(ctx: Program, declaration: Node): string | undefined {
  let list: Node | undefined = declaration
  while (list?.kind === SyntaxKind.VariableDeclaration || list?.kind === SyntaxKind.BindingElement || list?.kind === SyntaxKind.ObjectBindingPattern || list?.kind === SyntaxKind.ArrayBindingPattern) list = list.parent
  if (list === undefined || list.kind === SyntaxKind.Parameter || (list.kind === SyntaxKind.VariableDeclarationList && ["let", "var"].includes(bindingKind(list)))) return undefined
  // JavaScript has an error for each write to a `const`, whatever `eval` runs.
  return firstWrite(ctx, declaration, list === declaration)
}

/** Where the program writes `declaration`, a `let` of a module; in words (T-P6-325). An `eval` in its file can write it. */
export const letWrittenAt = (ctx: Program, declaration: Node): string | undefined => firstWrite(ctx, declaration, true)

interface Program {
  readonly adapter: CheckerAdapter
  readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string
}

function firstWrite(ctx: Program, declaration: Node, byEval: boolean): string | undefined {
  const { names, evals } = writesOf(ctx.adapter, ctx.sourceFiles)
  const write = names.get(placeOf(declaration)) ?? (byEval ? evals.get(declaration.getSourceFile().fileName) : undefined)
  if (write === undefined) return undefined
  const { file, line, column } = spanOf(write, write.getSourceFile() as SourceFile, ctx.repoRoot)
  return `${file}:${line}:${column}`
}

export const writtenDetail = (write: string): string => `is written at ${write}, and a reader gets what is there then`
