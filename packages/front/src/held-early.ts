import type { Assumption, SourceSpan, TsirProgram } from "@ts-lean/tsir"

import { loadOrder, type LoadedProgram, type LoadedUnit, type LoadOrder } from "./lower/load-order.ts"
import { isAmbientStatement, isInstantiatedNamespace } from "./lower/module-init.ts"
import type { DeclarationOutcome } from "./lower/module.ts"
import { projectCode } from "./lower/project-code.ts"
import { children, hasModifier, isFunctionLike, same, textOf } from "./lower/syntax-shape.ts"
import type { LoadedProject } from "./project.ts"
import { spanOf } from "./span.ts"
import { bindingKind, CheckerPanicError, certain, SyntaxKind, type CheckerAdapter, type Node, type SourceFile, type VariableStatement } from "./tsapi.ts"

/**
 * Who can call a function before the values it reads are there (T-P6-640, EL-COMP-007 §9)?
 *
 * The model reads a constant as the value that its initializer gives it. In Node the constant has none until its line has run, and never
 * has one when the loading of the module throws before it. A function that reads it can be called all the same, by whoever got hold of it:
 * code between the two that names it, or another file of an import cycle. Whether that code calls it, and when, the source does not always
 * show, so each such function has an entry that names the value.
 */

/** `a:held-early.<declaration>.1` */
const HELD_EARLY_PREFIX = "a:held-early."
/** `ModuleKind.CommonJS` */
const COMMON_JS = 1
/** `ModuleKind.ESNext`, as the checker names the format of a file */
const ES_FORMAT = 99

interface Unit extends LoadedUnit {
  readonly path: string
  /** A `function` declaration: it exists before the code of its file runs. */
  readonly isHoisted: boolean
  /** It has no value until its line has run. */
  readonly isValue: boolean
  /** The pieces of it that run with its line: they can call something, and they can throw. */
  readonly running: readonly Node[]
}

/** A function, or an object or a class with one, that somebody can hold before `value` is there. */
interface HeldEarly {
  readonly unit: Unit
  /** The first value it reads that can be missing. */
  readonly value: Unit
  /** The code that can have it by then; `undefined`: another file of the cycle, once the loading has thrown. */
  readonly holder: Node | undefined
}

const TYPE_KEYWORDS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.AnyKeyword, SyntaxKind.UnknownKeyword, SyntaxKind.NeverKeyword, SyntaxKind.VoidKeyword, SyntaxKind.UndefinedKeyword, SyntaxKind.ObjectKeyword, SyntaxKind.StringKeyword, SyntaxKind.NumberKeyword, SyntaxKind.BooleanKeyword,
  SyntaxKind.BigIntKeyword, SyntaxKind.SymbolKeyword,
])
const isType = (node: Node): boolean =>
  TYPE_KEYWORDS.has(node.kind) || (node.kind >= SyntaxKind.FirstTypeNode && node.kind <= SyntaxKind.LastTypeNode) || node.kind === SyntaxKind.InterfaceDeclaration || node.kind === SyntaxKind.TypeAliasDeclaration

/** The forms that surely run nothing when their line does, neither code of the program nor of anybody else; `running` says of some what else has to
 * hold. Every other kind counts as code that can call something and can throw, one that TypeScript adds with them. */
export const RUNS_NOTHING: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.Identifier, SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.NumericLiteral, SyntaxKind.BigIntLiteral, SyntaxKind.RegularExpressionLiteral,
  SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword, SyntaxKind.NullKeyword, SyntaxKind.ObjectLiteralExpression, SyntaxKind.PropertyAssignment, SyntaxKind.ShorthandPropertyAssignment,
  SyntaxKind.ArrayLiteralExpression, SyntaxKind.OmittedExpression, SyntaxKind.ComputedPropertyName,
  SyntaxKind.FunctionDeclaration, SyntaxKind.FunctionExpression, SyntaxKind.ArrowFunction, SyntaxKind.MethodDeclaration, SyntaxKind.GetAccessor, SyntaxKind.SetAccessor, SyntaxKind.Constructor,
  SyntaxKind.ClassDeclaration, SyntaxKind.ClassExpression, SyntaxKind.PropertyDeclaration, SyntaxKind.SemicolonClassElement, SyntaxKind.EnumDeclaration, SyntaxKind.EnumMember,
  SyntaxKind.VariableDeclaration, SyntaxKind.ExportAssignment, SyntaxKind.EmptyStatement,
  SyntaxKind.ParenthesizedExpression, SyntaxKind.AsExpression, SyntaxKind.SatisfiesExpression, SyntaxKind.TypeAssertionExpression, SyntaxKind.NonNullExpression,
  SyntaxKind.PropertyAccessExpression, SyntaxKind.ConditionalExpression, SyntaxKind.TypeOfExpression, SyntaxKind.VoidExpression, SyntaxKind.BinaryExpression, SyntaxKind.PrefixUnaryExpression,
])
/** The operators that look at a value and do not ask an object for its primitive value. */
const ASKS_NOTHING: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken])
const PRIMITIVES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.NumericLiteral, SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword])
type Operands = Node & { readonly expression: Node; readonly left: Node; readonly right: Node; readonly operatorToken: Node; readonly operand: Node; readonly operator: SyntaxKind }
/** Literals, and operators on them: the values of an enum. A division of `bigint` literals can throw. */
const isPrimitive = (node: Node): boolean => {
  const { left, right, operand } = node as Operands
  return PRIMITIVES.has(node.kind) || (node.kind === SyntaxKind.BinaryExpression ? isPrimitive(left) && isPrimitive(right) : node.kind === SyntaxKind.PrefixUnaryExpression && (operand.kind === SyntaxKind.BigIntLiteral || isPrimitive(operand)))
}
/** The outermost pieces of `node` that can run something when its line does. `isField`: whether a member of this name is surely no accessor. */
export function running(node: Node, isField: (member: Node) => boolean): readonly Node[] {
  if (isType(node) || isModifier(node)) return []
  // A decorator is handed what it decorates.
  if (!RUNS_NOTHING.has(node.kind) || children(node).some(({ kind }) => kind === SyntaxKind.Decorator)) return [node]
  const inside = (parts: readonly (Node | undefined)[]): readonly Node[] => parts.flatMap((part) => (part === undefined ? [] : running(part, isField)))
  const { name, initializer } = node as Node & { readonly name?: Node; readonly initializer?: Node }
  const { expression, left, right, operatorToken, operator } = node as Operands
  if (isFunctionLike(node)) return inside([name])
  switch (node.kind) {
    // An object that is a key gives its text.
    case SyntaxKind.ComputedPropertyName:
      return isPrimitive(expression) ? [] : [node]
    case SyntaxKind.ClassDeclaration:
    case SyntaxKind.ClassExpression:
      return children(node).flatMap((part) => (part.kind === SyntaxKind.HeritageClause ? (isImplements(part) ? [] : inside(children(part).map((base) => (base as Operands).expression))) : running(part, isField)))
    case SyntaxKind.PropertyDeclaration:
      if (!hasModifier(node, SyntaxKind.StaticKeyword) || initializer === undefined) return inside([name])
      // Without `useDefineForClassFields` it is an assignment, which a setter of the class below it sees: the class names that one.
      return isField(name!) ? inside([name, initializer]) : [node.parent]
    // As a pattern reads members and iterators; what a `using` holds is cleaned up when the loading ends, by a throw too.
    case SyntaxKind.VariableDeclaration:
      return name!.kind === SyntaxKind.Identifier && (node.parent.kind !== SyntaxKind.VariableDeclarationList || !/using/i.test(bindingKind(node.parent))) ? inside([initializer]) : [node]
    // `E[E.A = value] = "A"`: the value becomes a key.
    case SyntaxKind.EnumMember:
      return initializer === undefined || isPrimitive(initializer) ? [] : [node]
    case SyntaxKind.PropertyAccessExpression:
      return isField(name!) ? inside([expression]) : [node]
    case SyntaxKind.BinaryExpression:
      return ASKS_NOTHING.has(operatorToken.kind) ? inside([left, right]) : isPrimitive(node) ? [] : [node]
    case SyntaxKind.PrefixUnaryExpression:
      return operator === SyntaxKind.ExclamationToken ? inside(children(node)) : isPrimitive(node) ? [] : [node]
    case SyntaxKind.ConditionalExpression: {
      const { condition, whenTrue, whenFalse } = node as Node & { readonly condition: Node; readonly whenTrue: Node; readonly whenFalse: Node }
      return inside([condition, whenTrue, whenFalse])
    }
    default:
      return inside(children(node))
  }
}
const MODIFIERS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ExportKeyword, SyntaxKind.DefaultKeyword, SyntaxKind.DeclareKeyword, SyntaxKind.AbstractKeyword, SyntaxKind.AsyncKeyword, SyntaxKind.StaticKeyword, SyntaxKind.ReadonlyKeyword, SyntaxKind.ConstKeyword])
const isModifier = (node: Node): boolean => MODIFIERS.has(node.kind)
const isImplements = (node: Node): boolean => (node as unknown as { readonly token?: SyntaxKind }).token === SyntaxKind.ImplementsKeyword

function hasFunction(node: Node): boolean {
  return !isType(node) && (isFunctionLike(node) || node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression || children(node).some(hasFunction))
}

const isImport = ({ kind }: Node): boolean => kind === SyntaxKind.ImportDeclaration || kind === SyntaxKind.ExportDeclaration || kind === SyntaxKind.ImportEqualsDeclaration
const VALUES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.VariableStatement, SyntaxKind.ClassDeclaration, SyntaxKind.EnumDeclaration, SyntaxKind.ModuleDeclaration, SyntaxKind.ExportAssignment, SyntaxKind.ImportEqualsDeclaration])

function unitsOf(path: string, file: SourceFile, isField: (member: Node) => boolean): Unit[] {
  const units: Unit[] = []
  for (const statement of file.statements) {
    if (isType(statement) || isAmbientStatement(statement) || statement.kind === SyntaxKind.ModuleDeclaration && !isInstantiatedNamespace(statement)) continue
    if (statement.kind === SyntaxKind.EnumDeclaration && hasModifier(statement, SyntaxKind.ConstKeyword)) continue
    const nodes = statement.kind === SyntaxKind.VariableStatement ? (statement as VariableStatement).declarationList.declarations : [statement]
    for (const node of nodes) {
      const isHoisted = statement.kind === SyntaxKind.FunctionDeclaration
      units.push({ key: `${path}:${node.pos}`, path, file, statement, node, isHoisted, isValue: VALUES.has(statement.kind), running: isImport(statement) ? [] : running(node, isField) })
    }
  }
  return units
}

function accessorNames(files: Iterable<SourceFile>): ReadonlySet<string> | undefined {
  const names = new Set<string>()
  let isKnown = true
  const visit = (node: Node): void => {
    if (node.kind === SyntaxKind.GetAccessor || node.kind === SyntaxKind.SetAccessor) {
      const { name } = node as Node & { readonly name: Node }
      const text = textOf(name)
      if (text === undefined || name.kind === SyntaxKind.ComputedPropertyName) isKnown = false
      else names.add(text)
    }
    node.forEachChild(visit)
  }
  for (const file of files) visit(file)
  return isKnown ? names : undefined
}

class Holders {
  private readonly units = new Map<string, readonly Unit[]>()
  private readonly order: LoadOrder
  private readonly named = new Map<string, ReadonlySet<Unit>>()
  private readonly reached = new Map<string, ReadonlySet<Unit>>()
  private readonly handedOut = new Map<string, ReadonlySet<Unit>>()
  private readonly adapter: CheckerAdapter
  private readonly files: ReadonlyMap<string, SourceFile>
  private readonly isEsModule: (file: string) => boolean
  /** The names of the accessors of the program; `undefined`: one of them can have any name. */
  private readonly accessors: ReadonlySet<string> | undefined

  constructor(adapter: CheckerAdapter, options: LoadedProgram<Unit>["options"], files: ReadonlyMap<string, SourceFile>, isEsModule: (file: string) => boolean) {
    this.adapter = adapter
    this.isEsModule = isEsModule
    this.files = files
    this.accessors = accessorNames(files.values())
    for (const [path, file] of files) this.units.set(path, unitsOf(path, file, (member) => this.isField(member)))
    this.order = loadOrder<Unit>({ adapter, options, files, unitsOf: (file) => this.units.get(file.fileName.toLowerCase()) ?? [], unitOf: (file, declaration) => this.unitAt(file.fileName.toLowerCase(), declaration) })
  }

  /** Whether reading `member` runs nothing: every declaration of it is the program's, and no accessor of the program has its name, whatever a
   * type says. An accessor that a call makes (`Object.defineProperty`) is no gap: that call runs, and it names what the accessor calls. */
  private isField(member: Node): boolean {
    if (this.accessors === undefined || this.accessors.has(textOf(member) ?? "")) return false
    try {
      const symbol = certain(() => this.adapter.symbolAt(member))
      const declarations = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol), (path) => this.files.has(path.toLowerCase())))
      return declarations.length > 0 && declarations.every(({ kind }) => kind !== SyntaxKind.GetAccessor && kind !== SyntaxKind.SetAccessor)
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      return false
    }
  }

  private unitAt(path: string, declaration: Node): Unit | undefined {
    return this.units.get(path)?.find(({ node }) => node.pos <= declaration.pos && declaration.end <= node.end)
  }

  /** The units that the code of `unit` names, its functions with it. */
  private names(unit: Unit): ReadonlySet<Unit> {
    const known = this.named.get(unit.key)
    if (known !== undefined) return known
    const found = this.namesIn(unit, [unit.node])
    this.named.set(unit.key, found)
    return found
  }

  private namesIn(unit: Unit, nodes: readonly Node[]): Set<Unit> {
    const found = new Set<Unit>()
    const all = (path: string): void => this.units.get(path)?.forEach((other) => found.add(other))
    const names: Node[] = []
    const visit = (node: Node, isOfFile: boolean): void => {
      if (isType(node)) return
      if (node.kind === SyntaxKind.Identifier) names.push(node)
      if (node.kind === SyntaxKind.ThisKeyword && isOfFile) all(unit.path)
      const isOwnThis = isFunctionLike(node) && node.kind !== SyntaxKind.ArrowFunction || node.kind === SyntaxKind.PropertyDeclaration || node.kind === SyntaxKind.ClassStaticBlockDeclaration
      node.forEachChild((child) => visit(child, isOfFile && !isOwnThis))
    }
    for (const node of nodes) visit(node, true)
    try {
      const symbols = certain(() => this.adapter.symbolsAt(names))
      for (const [at, name] of names.entries()) {
        const symbol = name.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? certain(() => this.adapter.shorthandValueSymbol(name.parent!)) : symbols[at]
        const declarations = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol), (path) => this.files.has(path.toLowerCase())))
        // What gives the file's names to whoever has it: the objects of CommonJS, and code that is built in the file. The program can declare them.
        const isOutside = declarations.every((each) => each.kind !== SyntaxKind.SourceFile && this.unitAt((each.getSourceFile() as SourceFile).fileName.toLowerCase(), each) === undefined)
        if (isOutside && /^(?:exports|module|eval|require)$/.test(textOf(name) ?? "")) all(unit.path)
        for (const declaration of declarations) {
          const path = (declaration.getSourceFile() as SourceFile).fileName.toLowerCase()
          if (declaration.kind === SyntaxKind.SourceFile) {
            const parent = name.parent as (Node & { readonly expression?: Node }) | undefined
            if (parent?.kind !== SyntaxKind.PropertyAccessExpression || !same(parent.expression, name)) all(path)
            continue
          }
          const other = this.unitAt(path, declaration)
          if (other !== undefined && other !== unit) found.add(other)
        }
      }
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      for (const path of this.units.keys()) all(path)
    }
    return found
  }

  /** What the code of `unit` names, and the code of that in turn. */
  private reach(unit: Unit): ReadonlySet<Unit> {
    return this.closure(this.reached, unit, () => this.names(unit))
  }
  /** The same of the code that runs with its line. */
  private handed(unit: Unit): ReadonlySet<Unit> {
    return this.closure(this.handedOut, unit, () => this.namesIn(unit, unit.running))
  }
  private closure(known: Map<string, ReadonlySet<Unit>>, unit: Unit, first: () => ReadonlySet<Unit>): ReadonlySet<Unit> {
    const before = known.get(unit.key)
    if (before !== undefined) return before
    // A set grows while it is walked.
    const found = new Set(first())
    for (const other of found) for (const next of this.names(other)) found.add(next)
    known.set(unit.key, found)
    return found
  }

  /** Whether `value` can be missing although `unit` exists. */
  private isMissing(unit: Unit, value: Unit): boolean {
    if (!value.isValue || value === unit) return false
    if (value.path === unit.path) return unit.isHoisted || value.node.pos > unit.node.pos
    // On a cycle a `function` declaration can be called before the other imports of its file are loaded.
    if (this.order.cycleOf(unit.path).size > 0) return unit.isHoisted || this.order.isLate(unit.path, unit.node.pos, value.path)
    return !this.order.areEs && this.order.lastImportAt(unit.path) > (unit.isHoisted ? -1 : unit.node.pos)
  }

  private runsBefore(code: Unit, value: Unit): boolean {
    if (code.running.length === 0) return false
    if (code.path === value.path) return code.node.pos <= value.node.pos
    if (this.order.cycleOf(code.path).size > 0) return this.order.isLate(code.path, code.node.pos, value.path)
    return !this.order.areEs && this.order.lastImportAt(code.path) > code.node.pos
  }

  *held(): Generator<HeldEarly> {
    const active = [...this.units.values()].flat().filter(({ running: parts }) => parts.length > 0)
    for (const units of this.units.values()) {
      for (const unit of units) {
        if (isImport(unit.statement) || !hasFunction(unit.node)) continue
        const missing = [...this.reach(unit)].filter((value) => this.isMissing(unit, value)).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.node.pos - b.node.pos))
        if (missing.length === 0) continue
        const found = this.holderOf(unit, missing, active)
        if (found !== undefined) yield { unit, ...found }
      }
    }
  }

  private holderOf(unit: Unit, missing: readonly Unit[], active: readonly Unit[]): Omit<HeldEarly, "unit"> | undefined {
    for (const value of missing) {
      // Its own line can hand on the function that reads the value: `const g = Effect.sync(() => limit)`.
      const holder = active.find((code) => this.runsBefore(code, value) && (code === unit ? unit.running.some(hasFunction) && this.handed(unit).has(value) : this.handed(code).has(unit)))
      if (holder !== undefined) return { value, holder: holder.running[0] }
    }
    const cycle = this.order.cycleOf(unit.path)
    // Under CommonJS a file of the cycle that has ended keeps what it has, although the loading has thrown. Where all of them are ES
    // modules, all fail with it, and nobody gets to what they export.
    if (cycle.size < 2 || [...cycle].every((file) => this.isEsModule(file))) return undefined
    const throws = [...cycle].some((file) => this.order.loadedBy(file).some((loaded) => this.order.loadsUnread(loaded) || (!cycle.has(loaded) && active.some(({ path }) => path === loaded))))
    const value = missing.find((each) => throws || active.some((code) => cycle.has(code.path) && this.runsBefore(code, each)))
    return value === undefined ? undefined : { value, holder: undefined }
  }
}

/** The functions, and the constants and classes with one, that can run before a value they read is there: one assumption for each, by the
 * path of its module. */
export function heldEarlyAssumptions(program: TsirProgram, outcomes: readonly DeclarationOutcome[], { adapter, program: checked, sourceFiles }: LoadedProject, repoRoot: string): ReadonlyMap<string, readonly Assumption[]> {
  const files = new Map(projectCode(sourceFiles).map((file) => [file.fileName.toLowerCase(), file] as const))
  const options = checked.getCompilerOptions()
  // Node takes a file for an ES module by its ending or by the nearest package.json, unless TypeScript writes CommonJS. The checker says it only
  // where its options make it read that file, and in doubt the file is none.
  const isEsModule = (path: string): boolean => options.module !== COMMON_JS && checked.getSourceFileMetadata(files.get(path)!.fileName)?.impliedNodeFormat === ES_FORMAT
  const out = new Map<string, Assumption[]>()
  const modules = new Map(program.modules.map((module) => [module.path as string, module]))
  for (const { unit, value, holder } of new Holders(adapter, options, files, isEsModule).held()) {
    const span = spanOf(unit.statement, unit.file, repoRoot)
    const module = modules.get(span.file)
    if (module === undefined) continue
    const name = nameOf(unit)
    const placeOf = (node: Node, file: SourceFile): string => {
      const { file: path, line, column } = spanOf(node, file, repoRoot)
      return `${path}:${line}:${column}`
    }
    const isOne = unit.statement.kind !== SyntaxKind.VariableStatement
    const holds = (outer: SourceSpan, inner: SourceSpan): boolean => inner.file === outer.file && outer.start <= inner.start && inner.end <= outer.end
    // A variable shares its span with the others of its statement. Every other declaration is the one that stands there, whatever its name.
    const declarations = [...module.functions, ...module.constants].filter((decl) => (isOne ? holds(span, decl.span) : decl.name === name || decl.name.startsWith(`${name}__`)))
    // A refusal of a function and a namespace of one name spans both.
    const isOf = (other: SourceSpan | undefined): boolean => other !== undefined && (holds(span, other) || holds(other, span))
    if (declarations.length === 0 && !outcomes.some((outcome) => outcome.status !== "extracted" && isOf(outcome.span) && (isOne || !isNamed(unit) || outcome.decl.endsWith(`#${name}`)))) {
      throw new Error(`ts-lean internal error: ${placeOf(unit.node, unit.file)} can run before a value it reads is there, and nothing says what became of it`)
    }
    for (const decl of declarations) {
      const missing = `\`${nameOf(value)}\` (${placeOf(value.node, value.file)}) has none until its line has run`
      const held = holder !== undefined ? `, and the code at ${placeOf(holder, holder.getSourceFile() as SourceFile)} can run before that and has a way to \`${decl.name}\`` : `, and never has one when the loading throws before that; a file whose imports lead back to ${span.file} still has a way to \`${decl.name}\` then`
      const note = `no code of \`${decl.name}\` runs before each value that it reads at module level is there (EL-COMP-007 §9, ASSUMED): ${missing}${held}. In Node such a run finds \`undefined\`, or throws a \`ReferenceError\``
      out.set(module.path, [...(out.get(module.path) ?? []), { id: `${HELD_EARLY_PREFIX}${decl.name}.1` as Assumption["id"], k: "external", span, note }])
    }
  }
  return out
}

/** Whether it has a name of its own, and is no pattern. */
const isNamed = ({ node }: Unit): boolean => (node as unknown as { readonly name?: Node }).name?.kind === SyntaxKind.Identifier
const nameOf = ({ node, statement }: Unit): string => textOf((node as unknown as { readonly name?: Node }).name) ?? (statement.kind === SyntaxKind.ExportAssignment || statement.kind === SyntaxKind.FunctionDeclaration || statement.kind === SyntaxKind.ClassDeclaration ? "default" : "a destructured name")
