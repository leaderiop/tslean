import { stronglyConnected, type Assumption, type SourceSpan, type TsirProgram } from "@ts-lean/tsir"

import { loadOrder, type LoadedProgram, type LoadedUnit, type LoadOrder } from "./lower/load-order.ts"
import { isAmbientStatement, isInstantiatedNamespace } from "./lower/module-init.ts"
import type { DeclarationOutcome } from "./lower/module.ts"
import { loadsBackOf } from "./lower/loads-the-project.ts"
import { projectCode } from "./lower/project-code.ts"
import { allAround, children, hasModifier, holdersIn, isFunctionLike, same, spanWithin, textOf } from "./lower/syntax-shape.ts"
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
  /** The pieces of it that can call something when its line runs. */
  readonly running: readonly Node[]
  /** The pieces that can throw then, these with them. */
  readonly throwing: readonly Node[]
}

/** A function, or an object or a class with one, that somebody can hold before `value` is there. */
interface HeldEarly {
  readonly unit: Unit
  /** The first value it reads that can be missing. */
  readonly value: Unit
  /** The code that can have it by then; `undefined`: another file of the cycle, once the loading has thrown. */
  readonly holder: Node | undefined
  /** The place that can get at a loaded module, where that is the only way to `unit`. */
  readonly loader?: Node
}

const TYPE_KEYWORDS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.AnyKeyword, SyntaxKind.UnknownKeyword, SyntaxKind.NeverKeyword, SyntaxKind.VoidKeyword, SyntaxKind.UndefinedKeyword, SyntaxKind.ObjectKeyword, SyntaxKind.StringKeyword, SyntaxKind.NumberKeyword, SyntaxKind.BooleanKeyword,
  SyntaxKind.BigIntKeyword, SyntaxKind.SymbolKeyword,
])
const isType = (node: Node): boolean =>
  TYPE_KEYWORDS.has(node.kind) || (node.kind >= SyntaxKind.FirstTypeNode && node.kind <= SyntaxKind.LastTypeNode) || node.kind === SyntaxKind.TypeParameter || node.kind === SyntaxKind.InterfaceDeclaration || node.kind === SyntaxKind.TypeAliasDeclaration

/** The forms that surely run nothing when their line does, neither code of the program nor of anybody else; `running` says of some what else has to
 * hold, and which of them can throw. Every other kind counts as code that can do both, one that TypeScript adds with them. */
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
/** Whether a decorator stands before it, before a member of it or before a parameter of one. */
const isDecorated = (node: Node): boolean =>
  children(node).some((part) => part.kind === SyntaxKind.Decorator || ((isFunctionLike(part) || part.kind === SyntaxKind.PropertyDeclaration || part.kind === SyntaxKind.Parameter) && isDecorated(part)))
/** The outermost pieces of `node` that can run something when its line does. `isField`: whether a member of this name is surely no accessor.
 * With `canThrow` those too that run nothing and can throw: a name before its line has run, a member of a value that is not there. */
export function running(node: Node, isField: (member: Node) => boolean, canThrow = false): readonly Node[] {
  if (isType(node) || isModifier(node)) return []
  if (!RUNS_NOTHING.has(node.kind)) return [node]
  const inside = (parts: readonly (Node | undefined)[]): readonly Node[] => parts.flatMap((part) => (part === undefined ? [] : running(part, isField, canThrow)))
  const { name, initializer } = node as Node & { readonly name?: Node; readonly initializer?: Node }
  const { expression, left, right, operatorToken, operator } = node as Operands
  /** A name that is written there runs nothing. */
  const key = name?.kind === SyntaxKind.ComputedPropertyName ? name : undefined
  if (isFunctionLike(node)) return inside([key])
  switch (node.kind) {
    case SyntaxKind.Identifier:
    case SyntaxKind.ShorthandPropertyAssignment:
      return canThrow ? [node] : []
    case SyntaxKind.PropertyAssignment:
      return inside([key, initializer])
    // An object that is a key gives its text.
    case SyntaxKind.ComputedPropertyName:
      return isPrimitive(expression) ? [] : [node]
    case SyntaxKind.ClassDeclaration:
    case SyntaxKind.ClassExpression:
      // A decorator is handed the class, or the object that its instances share, with every member.
      if (isDecorated(node)) return [node]
      return children(node).flatMap((part) => {
        if (part.kind === SyntaxKind.HeritageClause) return isImplements(part) ? [] : canThrow ? [part] : inside(children(part).map((base) => (base as Operands).expression))
        return part === name ? [] : inside([part])
      })
    case SyntaxKind.PropertyDeclaration:
      if (!hasModifier(node, SyntaxKind.StaticKeyword) || initializer === undefined) return inside([key])
      // Without `useDefineForClassFields` it is an assignment, which a setter of the class below it sees: the class names that one.
      return isField(name!) ? inside([key, initializer]) : [node.parent]
    // As a pattern reads members and iterators; what a `using` holds is cleaned up when the loading ends, by a throw too.
    case SyntaxKind.VariableDeclaration:
      return name!.kind === SyntaxKind.Identifier && (node.parent.kind !== SyntaxKind.VariableDeclarationList || !/using/i.test(bindingKind(node.parent))) ? inside([initializer]) : [node]
    // `E[E.A = value] = "A"`: the value becomes a key.
    case SyntaxKind.EnumMember:
      return initializer === undefined || isPrimitive(initializer) ? [] : [node]
    case SyntaxKind.EnumDeclaration:
      return inside(children(node).filter(({ kind }) => kind === SyntaxKind.EnumMember))
    case SyntaxKind.PropertyAccessExpression:
      return !canThrow && isField(name!) ? inside([expression]) : [node]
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

/** A call signature: the function that runs stands below it. */
const isSignature = (node: Node): boolean => node.kind === SyntaxKind.FunctionDeclaration && (node as unknown as { readonly body?: Node }).body === undefined

function hasFunction(node: Node): boolean {
  return !isType(node) && (isFunctionLike(node) || node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression || children(node).some(hasFunction))
}

const isImport = ({ kind }: Node): boolean => kind === SyntaxKind.ImportDeclaration || kind === SyntaxKind.ExportDeclaration || kind === SyntaxKind.ImportEqualsDeclaration
/** What loads another file, or a package. */
const isLoading = (statement: Node): boolean =>
  isImport(statement) && (statement.kind !== SyntaxKind.ImportEqualsDeclaration || (statement as Node & { readonly moduleReference: Node }).moduleReference.kind === SyntaxKind.ExternalModuleReference)
const VALUES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.VariableStatement, SyntaxKind.ClassDeclaration, SyntaxKind.EnumDeclaration, SyntaxKind.ModuleDeclaration, SyntaxKind.ExportAssignment, SyntaxKind.ImportEqualsDeclaration])

function unitsOf(path: string, file: SourceFile, isField: (member: Node) => boolean): Unit[] {
  const units: Unit[] = []
  for (const statement of file.statements) {
    if (isType(statement) || isAmbientStatement(statement) || statement.kind === SyntaxKind.ModuleDeclaration && !isInstantiatedNamespace(statement)) continue
    if (statement.kind === SyntaxKind.EnumDeclaration && hasModifier(statement, SyntaxKind.ConstKeyword)) continue
    const nodes = statement.kind === SyntaxKind.VariableStatement ? (statement as VariableStatement).declarationList.declarations : [statement]
    for (const node of nodes) {
      const isHoisted = statement.kind === SyntaxKind.FunctionDeclaration
      units.push({ key: `${path}:${node.pos}`, path, file, statement, node, isHoisted, isValue: VALUES.has(statement.kind) || isImport(statement), running: isLoading(statement) ? [] : running(node, isField), throwing: isLoading(statement) ? [] : running(node, isField, true) })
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

/** A set of units, a bit for each number. */
type Units = Uint32Array
const has = (units: Units, number: number): boolean => (units[number >>> 5]! & (1 << (number & 31))) !== 0

/** The least number from `from` on and below `to` that is in all of `sets`. */
function firstOf(sets: readonly Units[], from: number, to: number): number | undefined {
  for (let word = from >>> 5; word * 32 < to; word += 1) {
    let bits = word === from >>> 5 ? -1 << (from & 31) : -1
    for (const set of sets) bits &= set[word]!
    if (bits === 0) continue
    const number = word * 32 + 31 - Math.clz32(bits & -bits)
    return number < to ? number : undefined
  }
  return undefined
}

function* filtered<T>(items: Iterable<T>, isMeant: (item: T) => boolean): Generator<T> {
  for (const item of items) if (isMeant(item)) yield item
}

/** The numbers of the units of a file: from `from` on, below `to`. */
interface FileSpan {
  readonly path: string
  readonly from: number
  to: number
}

/** Units that run or throw something, in the order of the files. */
interface Codes {
  /** Those of each file, by their places. */
  readonly byFile: ReadonlyMap<string, readonly Unit[]>
  /** The same as they are listed, for a file where that is another order: what the parser makes of a comment comes before the statement round it. */
  readonly listed: ReadonlyMap<string, readonly Unit[]>
  /** Those that can run before the lines of another file. */
  readonly elsewhere: readonly Unit[]
}

class Holders {
  private readonly units = new Map<string, readonly Unit[]>()
  private readonly order: LoadOrder
  private readonly named = new Map<string, ReadonlySet<Unit>>()
  /** All units by path and then by place, the order in which a value is looked for. The number of a unit is its index here. */
  private readonly sorted: readonly Unit[]
  private readonly numbers = new Map<Unit, number>()
  private readonly spans = new Map<string, FileSpan>()
  private readonly unitWith: ReadonlyMap<string, (inner: Node) => readonly Unit[]>
  private readonly lineWith: ReadonlyMap<string, (place: Pick<SourceSpan, "start" | "end">) => readonly { readonly unit: Unit }[]>
  /** The values that can be missing somewhere. */
  private readonly values: Units
  private readonly reached = new Map<Unit, Units>()
  private readonly handedOut = new Map<Unit, Units>()
  private readonly holders = new Map<string, ReadonlyMap<number, Unit>>()
  private readonly esCycles = new Map<ReadonlySet<string>, boolean>()
  private readonly throwing = new Map<ReadonlySet<string>, boolean>()
  /** The place of each unit in the order of the files: the first code that has a unit is named. */
  private readonly places = new Map<Unit, number>()
  private readonly adapter: CheckerAdapter
  private readonly files: ReadonlyMap<string, SourceFile>
  private readonly isEsModule: (file: string) => boolean
  /** The names of the accessors of the program; `undefined`: one of them can have any name. */
  private readonly accessors: ReadonlySet<string> | undefined

  /** The first place where the program makes code out of a text or can get at a module that is loaded. */
  private readonly loaderAt: () => Node | undefined
  private asked: { readonly at: Node | undefined } | undefined

  constructor(adapter: CheckerAdapter, options: LoadedProgram<Unit>["options"], files: ReadonlyMap<string, SourceFile>, isEsModule: (file: string) => boolean, loaderAt: () => Node | undefined, outside: Pick<LoadedProgram<Unit>, "loadsBack" | "unseen">) {
    this.adapter = adapter
    this.loaderAt = loaderAt
    this.isEsModule = isEsModule
    this.files = files
    this.accessors = accessorNames(files.values())
    for (const [path, file] of files) this.units.set(path, unitsOf(path, file, (member) => this.isField(member)))
    this.unitWith = new Map([...this.units].map(([path, units]) => [path, holdersIn(units, ({ node }) => node)]))
    this.lineWith = new Map([...this.units].map(([path, units]) => [path, allAround(units.map((unit) => ({ start: unit.statement.pos, end: unit.statement.end, unit })))]))
    this.sorted = [...this.units.values()].flat().sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.node.pos - b.node.pos))
    for (const [number, unit] of this.sorted.entries()) {
      this.numbers.set(unit, number)
      const span = this.spans.get(unit.path)
      if (span === undefined) this.spans.set(unit.path, { path: unit.path, from: number, to: number + 1 })
      else span.to = number + 1
    }
    this.order = loadOrder<Unit>({ adapter, options, files, unitsOf: (file) => this.units.get(file.fileName.toLowerCase()) ?? [], unitOf: (file, declaration) => this.unitAt(file.fileName.toLowerCase(), declaration), ...outside })
    this.values = this.none()
    for (const [number, { isValue, statement, path }] of this.sorted.entries()) if (isValue && !(isLoading(statement) && this.isWhole(path))) this.values[number >>> 5]! |= 1 << (number & 31)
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
    return this.unitWith.get(path)?.(declaration)[0]
  }

  /** The first unit of the statement at `at`. */
  private lineAt(path: string, at: number): Unit | undefined {
    return this.lineWith.get(path)?.({ start: at, end: at + 1 })[0]?.unit
  }

  /** Whether nobody can have a value of the file before its code has ended, but by the name: only an ES module is not handed out half loaded. */
  private isWhole(path: string): boolean {
    return this.order.areEs || this.isEsModule(path)
  }

  /** The units that the code of `unit` names, its functions with it. */
  private names(unit: Unit): ReadonlySet<Unit> {
    const known = this.named.get(unit.key)
    if (known !== undefined) return known
    // Whoever uses one name of an import asks for no other of it.
    const found = isLoading(unit.statement) ? new Set<Unit>() : this.namesIn(unit, [unit.node])
    this.named.set(unit.key, found)
    return found
  }

  private namesIn(unit: Unit, nodes: readonly Node[]): Set<Unit> {
    const found = new Set<Unit>()
    const all = (path: string): void => this.units.get(path)?.forEach((other) => found.add(other))
    const everything = (): void => [...this.units.keys()].forEach(all)
    /** The lines that hand a name on: before they have run it is not there. */
    const lines = (reader: string, name: Node): void => {
      const known = this.order.linesTo(reader, name)
      if (known === undefined) return everything()
      for (const { path, at } of known) {
        const line = at === undefined ? undefined : this.lineAt(path, at)
        if (line === undefined) all(path)
        else if (line !== unit) found.add(line)
      }
    }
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
        const inFiles = (path: string): boolean => this.files.has(path.toLowerCase())
        // The name itself, where an import declares it: also one of a package.
        for (const own of symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(symbol, inFiles))) {
          const line = this.unitAt((own.getSourceFile() as SourceFile).fileName.toLowerCase(), own)
          if (line === undefined || line === unit || !isImport(line.statement)) continue
          found.add(line)
          if (line.path === unit.path) lines(unit.path, name)
        }
        const declarations = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol), inFiles))
        // What gives the file's names to whoever has it: the objects of CommonJS, and code that is built in the file. The program can declare them.
        const isOutside = declarations.every((each) => each.kind !== SyntaxKind.SourceFile && this.unitAt((each.getSourceFile() as SourceFile).fileName.toLowerCase(), each) === undefined)
        if (isOutside && /^(?:exports|module|eval|require)$/.test(textOf(name) ?? "")) all(unit.path)
        for (const declaration of declarations) {
          const path = (declaration.getSourceFile() as SourceFile).fileName.toLowerCase()
          if (declaration.kind === SyntaxKind.SourceFile) {
            const parent = name.parent as (Node & { readonly expression?: Node; readonly name?: Node }) | undefined
            if (parent?.kind === SyntaxKind.PropertyAccessExpression && same(parent.expression, name)) lines(unit.path, parent.name!)
            else all(path)
            continue
          }
          const other = this.unitAt(path, declaration)
          if (other !== undefined && other !== unit) found.add(other)
        }
      }
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      everything()
    }
    return found
  }

  private numberOf(unit: Unit): number {
    return this.numbers.get(unit)!
  }

  private none(): Units {
    return new Uint32Array((this.sorted.length + 31) >>> 5)
  }

  /** Puts `unit` into `units`, and what it reaches, where that is known. */
  private put(units: Units, unit: Unit): void {
    const number = this.numberOf(unit)
    units[number >>> 5]! |= 1 << (number & 31)
    const further = this.reached.get(unit)
    if (further !== undefined) for (let i = 0; i < units.length; i += 1) units[i]! |= further[i]!
  }

  /** Finds what the code of each of `units` names, and the code of that in turn. Units that name each other reach the same, and what they name
   * is known before them, so each name is followed once. */
  private follow(units: Iterable<Unit>): void {
    const open = new Set<Unit>()
    for (const unit of units) if (!this.reached.has(unit)) open.add(unit)
    // A set grows while it is walked.
    for (const unit of open) for (const next of this.names(unit)) if (!this.reached.has(next)) open.add(next)
    for (const group of stronglyConnected(open, (unit) => this.names(unit))) {
      const found = this.none()
      for (const unit of group) for (const next of this.names(unit)) this.put(found, next)
      for (const unit of group) this.reached.set(unit, found)
    }
  }

  /** What the code that runs with the line of `unit` names, and the code of that in turn. */
  private handed(unit: Unit): Units {
    const known = this.handedOut.get(unit)
    if (known !== undefined) return known
    const named = this.namesIn(unit, unit.running)
    this.follow(named)
    const found = this.none()
    for (const next of named) this.put(found, next)
    this.handedOut.set(unit, found)
    return found
  }

  /** The files of which `unit` reaches a value, in their order. */
  private *filesOf(reached: Units): Generator<FileSpan> {
    for (let at = firstOf([reached, this.values], 0, this.sorted.length); at !== undefined; ) {
      const span = this.spans.get(this.sorted[at]!.path)!
      yield span
      at = firstOf([reached, this.values], span.to, this.sorted.length)
    }
  }

  /** The number from which on the values of a file can be missing although `unit` exists: the place decides in its own file, and in another
   * one all are alike. An ES module has what it imports before its first line runs (`values`). */
  private missingFrom(unit: Unit, { path, from, to }: FileSpan): number {
    if (path === unit.path) return unit.isHoisted ? from : this.numberOf(unit) + 1
    // On a cycle a `function` declaration can be called before the other imports of its file are loaded.
    if (this.order.cycleOf(unit.path).size > 0) return unit.isHoisted || this.order.isLate(unit.path, unit.node.pos, path) ? from : to
    return !this.order.areEs && this.order.lastImportAt(unit.path) > (unit.isHoisted ? -1 : unit.node.pos) ? from : to
  }

  /** The first value that can be missing for `unit` where the program asks the loader itself: it can be handed out a file that has not ended, and
   * load one that imports such a file. What it gets goes from hand to hand (a member of `globalThis`, a list), so neither the order of the lines
   * nor the imports say who has it. */
  private firstHalfLoaded(unit: Unit): Unit | undefined {
    const reached = this.reached.get(unit)!
    for (const { path, from, to } of this.filesOf(reached)) {
      if (this.isWhole(path)) continue
      const at = firstOf([reached, this.values], path !== unit.path || unit.isHoisted ? from : this.numberOf(unit) + 1, to)
      if (at !== undefined) return this.sorted[at]
    }
    return undefined
  }

  private firstMissing(unit: Unit): Unit | undefined {
    const reached = this.reached.get(unit)!
    for (const span of this.filesOf(reached)) {
      const at = firstOf([reached, this.values], this.missingFrom(unit, span), span.to)
      if (at !== undefined) return this.sorted[at]
    }
    return undefined
  }

  /** Whether `code` runs before the lines of `path`, another file. */
  private runsBeforeFile(code: Unit, path: string): boolean {
    if (this.order.cycleOf(code.path).size > 0) return this.order.isLate(code.path, code.node.pos, path)
    return !this.order.areEs && this.order.lastImportAt(code.path) > code.node.pos
  }

  /** The first value that can be missing for `unit` and before whose line one of `codes` runs, with the first of these. `inFile`: the first
   * one of a file; it runs before every value that a later one runs before. `alone`: `unit` is one of them, for the values in it. */
  private firstBefore(unit: Unit, { inFile, elsewhere, alone }: { readonly inFile: (path: string) => Unit | undefined; readonly elsewhere: () => Iterable<Unit>; readonly alone?: Units }): { readonly value: Unit; readonly code: Unit } | undefined {
    const reached = this.reached.get(unit)!
    for (const span of this.filesOf(reached)) {
      const from = this.missingFrom(unit, span)
      const first = firstOf([reached, this.values], from, span.to)
      if (first === undefined) continue
      let best: { readonly at: number; readonly code: Unit } | undefined
      const offer = (at: number | undefined, code: Unit): void => {
        if (at !== undefined && (best === undefined || at < best.at || (at === best.at && this.places.get(code)! < this.places.get(best.code)!))) best = { at, code }
      }
      const own = inFile(span.path)
      if (own !== undefined) offer(firstOf([reached, this.values], Math.max(from, this.numberOf(own)), span.to), own)
      if (alone !== undefined && (span.path === unit.path || this.runsBeforeFile(unit, span.path))) offer(firstOf([reached, this.values, alone], span.path === unit.path ? Math.max(from, this.numberOf(unit)) : from, span.to), unit)
      for (const code of elsewhere()) {
        if (code.path === span.path || !this.runsBeforeFile(code, span.path)) continue
        offer(first, code)
        break
      }
      if (best !== undefined) return { value: this.sorted[best.at]!, code: best.code }
    }
    return undefined
  }

  *held(): Generator<HeldEarly> {
    const all = [...this.units.values()].flat()
    for (const [place, unit] of all.entries()) this.places.set(unit, place)
    const active = this.codesOf(all.filter(({ running: parts }) => parts.length > 0))
    const throwers = this.codesOf(all.filter(({ throwing }) => throwing.length > 0))
    const asking = all.filter((unit) => !isImport(unit.statement) && !isSignature(unit.node) && hasFunction(unit.node))
    this.follow(asking)
    for (const unit of asking) {
      const found = this.firstMissing(unit) === undefined ? undefined : this.holderOf(unit, active, throwers)
      const value = found === undefined ? this.firstHalfLoaded(unit) : undefined
      this.asked ??= value === undefined ? undefined : { at: this.loaderAt() }
      if (found !== undefined) yield { unit, ...found }
      else if (value !== undefined && this.asked?.at !== undefined) yield { unit, value, holder: undefined, loader: this.asked.at }
    }
  }

  private codesOf(codes: readonly Unit[]): Codes {
    const byFile = new Map<string, Unit[]>()
    for (const code of codes) {
      const inFile = byFile.get(code.path)
      if (inFile === undefined) byFile.set(code.path, [code])
      else inFile.push(code)
    }
    const listed = new Map<string, readonly Unit[]>()
    for (const [path, inFile] of byFile) {
      if (inFile.some((code, i) => i > 0 && this.numberOf(inFile[i - 1]!) > this.numberOf(code))) listed.set(path, [...inFile])
      inFile.sort((a, b) => this.numberOf(a) - this.numberOf(b))
    }
    return { byFile, listed, elsewhere: codes.filter((code) => this.order.cycleOf(code.path).size > 0 || (!this.order.areEs && this.order.lastImportAt(code.path) > code.node.pos)) }
  }

  /** The topmost code of the file `path` that has a way to each unit but itself, by the number of the unit. */
  private firstHolders(path: string, active: Codes): ReadonlyMap<number, Unit> {
    const known = this.holders.get(path)
    if (known !== undefined) return known
    const first = new Map<number, Unit>()
    const seen = this.none()
    for (const code of active.byFile.get(path) ?? []) {
      const handed = this.handed(code)
      const own = this.numberOf(code)
      for (let word = 0; word < seen.length; word += 1) {
        let more = handed[word]! & ~seen[word]!
        if (word === own >>> 5) more &= ~(1 << (own & 31))
        seen[word]! |= more
        for (; more !== 0; more &= more - 1) first.set(word * 32 + 31 - Math.clz32(more & -more), code)
      }
    }
    this.holders.set(path, first)
    return first
  }

  private holderOf(unit: Unit, active: Codes, throwers: Codes): Omit<HeldEarly, "unit"> | undefined {
    const number = this.numberOf(unit)
    // Its own line can hand on the function that reads the value: `const g = Effect.sync(() => limit)`.
    const alone = unit.running.some(hasFunction) ? { alone: this.handed(unit) } : {}
    const held = this.firstBefore(unit, {
      inFile: (path) => this.firstHolders(path, active).get(number),
      elsewhere: () => filtered(active.elsewhere, (code) => code !== unit && has(this.handed(code), number)),
      ...alone,
    })
    if (held !== undefined) {
      const { value, code } = held
      const listed = active.listed.get(value.path)?.find((each) => each !== unit && this.numberOf(each) <= this.numberOf(value) && has(this.handed(each), number))
      return { value, holder: (listed !== undefined && this.places.get(listed)! < this.places.get(code)! ? listed : code).running[0] }
    }
    const cycle = this.order.cycleOf(unit.path)
    // Under CommonJS a file of the cycle that has ended keeps what it has, although the loading has thrown. Where all of them are ES
    // modules, all fail with it, and nobody gets to what they export.
    if (cycle.size < 2 || this.isEsCycle(cycle)) return undefined
    const value = this.throwsOutside(cycle, throwers) ? this.firstMissing(unit) : this.firstBefore(unit, {
      inFile: (path) => (cycle.has(path) ? throwers.byFile.get(path)?.[0] : undefined),
      elsewhere: () => filtered(throwers.elsewhere, (code) => cycle.has(code.path)),
    })?.value
    return value === undefined ? undefined : { value, holder: undefined }
  }

  private isEsCycle(cycle: ReadonlySet<string>): boolean {
    let known = this.esCycles.get(cycle)
    if (known === undefined) this.esCycles.set(cycle, (known = [...cycle].every((file) => this.isEsModule(file))))
    return known
  }

  /** Whether what the cycle loads beside its own files can throw. */
  private throwsOutside(cycle: ReadonlySet<string>, throwers: Codes): boolean {
    let known = this.throwing.get(cycle)
    if (known === undefined) this.throwing.set(cycle, (known = [...cycle].some((file) => this.order.loadedBy(file).some((loaded) => this.order.loadsUnread(loaded) || (!cycle.has(loaded) && throwers.byFile.has(loaded))))))
    return known
  }
}

/** The functions, and the constants and classes with one, that can run before a value they read is there: one assumption for each, by the
 * path of its module. `unseen`: as if the code that can load what nobody sees loaded each file of the program (`load-order.ts`). */
export function heldEarlyAssumptions(program: TsirProgram, outcomes: readonly DeclarationOutcome[], project: LoadedProject, repoRoot: string, loaderAt: () => Node | undefined, unseen?: ReadonlySet<string>): ReadonlyMap<string, readonly Assumption[]> {
  const { adapter, program: checked, sourceFiles } = project
  const files = new Map(projectCode(sourceFiles).map((file) => [file.fileName.toLowerCase(), file] as const))
  const options = checked.getCompilerOptions()
  // Node takes a file for an ES module by its ending or by the nearest package.json, unless TypeScript writes CommonJS. The checker says it only
  // where its options make it read that file, and in doubt the file is none.
  const isEsModule = (path: string): boolean => options.module !== COMMON_JS && checked.getSourceFileMetadata(files.get(path)!.fileName)?.impliedNodeFormat === ES_FORMAT
  const out = new Map<string, Assumption[]>()
  const modules = new Map(program.modules.map((module) => [module.path as string, module]))
  for (const { unit, value, holder, loader } of new Holders(adapter, options, files, isEsModule, loaderAt, { loadsBack: loadsBackOf(project), unseen }).held()) {
    const span = spanOf(unit.statement, unit.file, repoRoot)
    const module = modules.get(span.file)
    if (module === undefined) continue
    const name = nameOf(unit)
    const placeOf = (node: Node, file: SourceFile): string => {
      const { file: path, line, column } = spanOf(node, file, repoRoot)
      return `${path}:${line}:${column}`
    }
    const isOne = unit.statement.kind !== SyntaxKind.VariableStatement
    // A variable shares its span with the others of its statement. Every other declaration is the one that stands there, whatever its name.
    const declarations = [...module.functions, ...module.constants].filter((decl) => (isOne ? spanWithin(decl.span, span) : decl.name === name || decl.name.startsWith(`${name}__`)))
    // A class that became a type and none of whose members became a function or was refused has nothing that runs of its own. What makes one names
    // it, and what it inherits is a function of the class above.
    const became = outcomes.filter((outcome) => outcome.span !== undefined && spanWithin(outcome.span, span))
    const isTypeAlone = became.some(({ decl }) => decl.startsWith("t:")) && !became.some(({ decl }) => decl.startsWith("v:"))
    if (declarations.length === 0 && isTypeAlone) continue
    // An outcome has the span of its statement, that of a function and a namespace of one name the span of both, and that of a refused overload
    // set can have the span of its first signature.
    const isOf = ({ decl, span: of }: DeclarationOutcome): boolean => of !== undefined && ((spanWithin(span, of) && (isOne || !isNamed(unit))) || (of.file === span.file && isNamed(unit) && decl.endsWith(`#${name}`)))
    if (declarations.length === 0 && !outcomes.some((outcome) => outcome.status !== "extracted" && isOf(outcome))) {
      throw new Error(`ts-lean internal error: ${placeOf(unit.node, unit.file)} can run before a value it reads is there, and nothing says what became of it`)
    }
    for (const decl of declarations) {
      const missing = isImport(value.statement) ? `the import at ${placeOf(value.node, value.file)} gives nothing until its line has run` : `\`${nameOf(value)}\` (${placeOf(value.node, value.file)}) has none until its line has run`
      const held = holder !== undefined ? `, and the code at ${placeOf(holder, holder.getSourceFile() as SourceFile)} can run before that and has a way to \`${decl.name}\`` : loader !== undefined ? `, and the code at ${placeOf(loader, loader.getSourceFile() as SourceFile)} can get at a file that has not ended, and so at \`${decl.name}\`` : `, and never has one when the loading throws before that; a file whose imports lead back to ${span.file} still has a way to \`${decl.name}\` then`
      const note = `no code of \`${decl.name}\` runs before each value that it reads at module level is there (EL-COMP-007 §9, ASSUMED): ${missing}${held}. In Node such a run finds \`undefined\`, or throws a \`ReferenceError\``
      out.set(module.path, [...(out.get(module.path) ?? []), { id: `${HELD_EARLY_PREFIX}${decl.name}.1` as Assumption["id"], k: "external", span, note }])
    }
  }
  return out
}

/** Whether it has a name of its own, and is no pattern. */
const isNamed = ({ node }: Unit): boolean => (node as unknown as { readonly name?: Node }).name?.kind === SyntaxKind.Identifier
const nameOf = ({ node, statement }: Unit): string => textOf((node as unknown as { readonly name?: Node }).name) ?? (statement.kind === SyntaxKind.ExportAssignment || statement.kind === SyntaxKind.FunctionDeclaration || statement.kind === SyntaxKind.ClassDeclaration ? "default" : "a destructured name")
