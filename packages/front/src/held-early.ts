import type { Assumption, TsirProgram } from "@ts-lean/tsir"

import { loadOrder, type LoadedProgram, type LoadedUnit, type LoadOrder } from "./lower/load-order.ts"
import { isAmbientStatement, isInstantiatedNamespace } from "./lower/module-init.ts"
import { projectCode } from "./lower/project-code.ts"
import { children, hasModifier, isFunctionLike, isWrapper, same, textOf } from "./lower/syntax-shape.ts"
import type { LoadedProject } from "./project.ts"
import { spanOf } from "./span.ts"
import { CheckerPanicError, certain, SyntaxKind, type CheckerAdapter, type Node, type SourceFile, type VariableStatement } from "./tsapi.ts"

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

/** What only makes a value: nothing of the program or of anybody else runs. */
const MAKES: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.Identifier, SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.NumericLiteral, SyntaxKind.BigIntLiteral, SyntaxKind.RegularExpressionLiteral,
  SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword, SyntaxKind.NullKeyword, SyntaxKind.ObjectLiteralExpression, SyntaxKind.ArrayLiteralExpression, SyntaxKind.PropertyAssignment,
  SyntaxKind.ShorthandPropertyAssignment, SyntaxKind.OmittedExpression, SyntaxKind.EnumDeclaration, SyntaxKind.EnumMember, SyntaxKind.VariableDeclaration, SyntaxKind.ExportAssignment,
  SyntaxKind.ConditionalExpression, SyntaxKind.TypeOfExpression, SyntaxKind.VoidExpression,
])
const ASKS_NOTHING: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken])
/** Whether the value of an expression can be anything but what its literals and operators make. */
const holdsName = (node: Node): boolean => node.kind === SyntaxKind.Identifier || node.kind === SyntaxKind.PropertyAccessExpression || node.kind === SyntaxKind.CallExpression || node.kind === SyntaxKind.ObjectLiteralExpression || children(node).some(holdsName)
/** The outermost pieces of `node` that run when its line does. `readsField`: whether a member is no accessor, so that reading it runs nothing. */
function running(node: Node, readsField: (member: Node) => boolean): readonly Node[] {
  if (isType(node) || node.kind === SyntaxKind.EmptyStatement || isModifier(node)) return []
  const inside = (parts: readonly Node[]): readonly Node[] => parts.flatMap((part) => running(part, readsField))
  if (node.kind === SyntaxKind.ComputedPropertyName) return inside(children(node))
  // A decorator is handed what it decorates.
  if (children(node).some(({ kind }) => kind === SyntaxKind.Decorator)) return [node]
  if (isFunctionLike(node)) return inside(children(node).filter(({ kind }) => kind === SyntaxKind.ComputedPropertyName))
  if (node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression) {
    return children(node).flatMap((part) => {
      if (part.kind === SyntaxKind.HeritageClause) return isImplements(part) ? [] : inside(children(part).map((base) => (base as unknown as { readonly expression: Node }).expression))
      if (part.kind === SyntaxKind.ClassStaticBlockDeclaration) return [part]
      if (part.kind !== SyntaxKind.PropertyDeclaration || hasModifier(part, SyntaxKind.StaticKeyword)) return children(part).some(({ kind }) => kind === SyntaxKind.Decorator) ? [node] : isFunctionLike(part) || part.kind === SyntaxKind.PropertyDeclaration ? inside(isFunctionLike(part) ? [part] : children(part)) : []
      return inside(children(part).filter(({ kind }) => kind === SyntaxKind.ComputedPropertyName))
    })
  }
  if (node.kind === SyntaxKind.PropertyAccessExpression && readsField((node as unknown as { readonly name: Node }).name)) return inside([(node as unknown as { readonly expression: Node }).expression])
  if (node.kind === SyntaxKind.BinaryExpression) {
    const { left, operatorToken, right } = node as unknown as { readonly left: Node; readonly operatorToken: Node; readonly right: Node }
    // The other operators ask an object for its primitive value.
    if (ASKS_NOTHING.has(operatorToken.kind) || !holdsName(node)) return inside([left, right])
  }
  if (node.kind === SyntaxKind.PrefixUnaryExpression && ((node as unknown as { readonly operator: SyntaxKind }).operator === SyntaxKind.ExclamationToken || !holdsName(node))) return inside(children(node))
  return MAKES.has(node.kind) || isWrapper(node) ? inside(children(node)) : [node]
}
const MODIFIERS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ExportKeyword, SyntaxKind.DefaultKeyword, SyntaxKind.DeclareKeyword, SyntaxKind.AbstractKeyword, SyntaxKind.AsyncKeyword, SyntaxKind.StaticKeyword, SyntaxKind.ReadonlyKeyword, SyntaxKind.ConstKeyword])
const isModifier = (node: Node): boolean => MODIFIERS.has(node.kind)
const isImplements = (node: Node): boolean => (node as unknown as { readonly token?: SyntaxKind }).token === SyntaxKind.ImplementsKeyword

function hasFunction(node: Node): boolean {
  return !isType(node) && (isFunctionLike(node) || node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression || children(node).some(hasFunction))
}

const isImport = ({ kind }: Node): boolean => kind === SyntaxKind.ImportDeclaration || kind === SyntaxKind.ExportDeclaration || kind === SyntaxKind.ImportEqualsDeclaration
const VALUES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.VariableStatement, SyntaxKind.ClassDeclaration, SyntaxKind.EnumDeclaration, SyntaxKind.ModuleDeclaration, SyntaxKind.ExportAssignment, SyntaxKind.ImportEqualsDeclaration])

function unitsOf(path: string, file: SourceFile, readsField: (member: Node) => boolean): Unit[] {
  const units: Unit[] = []
  for (const statement of file.statements) {
    if (isType(statement) || isAmbientStatement(statement) || statement.kind === SyntaxKind.ModuleDeclaration && !isInstantiatedNamespace(statement)) continue
    if (statement.kind === SyntaxKind.EnumDeclaration && hasModifier(statement, SyntaxKind.ConstKeyword)) continue
    const nodes = statement.kind === SyntaxKind.VariableStatement ? (statement as VariableStatement).declarationList.declarations : [statement]
    for (const node of nodes) {
      const isHoisted = statement.kind === SyntaxKind.FunctionDeclaration
      units.push({ key: `${path}:${node.pos}`, path, file, statement, node, isHoisted, isValue: VALUES.has(statement.kind), running: isImport(statement) ? [] : running(node, readsField) })
    }
  }
  return units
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

  constructor(adapter: CheckerAdapter, options: LoadedProgram<Unit>["options"], files: ReadonlyMap<string, SourceFile>, isEsModule: (file: string) => boolean) {
    this.adapter = adapter
    this.isEsModule = isEsModule
    this.files = files
    for (const [path, file] of files) this.units.set(path, unitsOf(path, file, (member) => this.isField(member)))
    this.order = loadOrder<Unit>({ adapter, options, files, unitsOf: (file) => this.units.get(file.fileName.toLowerCase()) ?? [], unitOf: (file, declaration) => this.unitAt(file.fileName.toLowerCase(), declaration) })
  }

  private isField(member: Node): boolean {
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
export function heldEarlyAssumptions(program: TsirProgram, { adapter, program: checked, sourceFiles }: LoadedProject, repoRoot: string): ReadonlyMap<string, readonly Assumption[]> {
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
    for (const decl of [...module.functions, ...module.constants]) {
      if (decl.name !== name && !decl.name.startsWith(`${name}__`) && !(unit.statement.kind === SyntaxKind.ClassDeclaration && decl.name.startsWith(`${name}.`))) continue
      const missing = `\`${nameOf(value)}\` (${placeOf(value.node, value.file)}) has none until its line has run`
      const held = holder !== undefined ? `, and the code at ${placeOf(holder, holder.getSourceFile() as SourceFile)} can run before that and has a way to \`${decl.name}\`` : `, and never has one when the loading throws before that; a file whose imports lead back to ${span.file} still has a way to \`${decl.name}\` then`
      const note = `no code of \`${decl.name}\` runs before each value that it reads at module level is there (EL-COMP-007 §9, ASSUMED): ${missing}${held}. In Node such a run finds \`undefined\`, or throws a \`ReferenceError\``
      out.set(module.path, [...(out.get(module.path) ?? []), { id: `${HELD_EARLY_PREFIX}${decl.name}.1` as Assumption["id"], k: "external", span, note }])
    }
  }
  return out
}

const nameOf = ({ node, statement }: Unit): string => textOf((node as unknown as { readonly name?: Node }).name) ?? (statement.kind === SyntaxKind.ExportAssignment || statement.kind === SyntaxKind.FunctionDeclaration || statement.kind === SyntaxKind.ClassDeclaration ? "default" : "a destructured name")
