import { dirname, resolve } from "node:path"
import { pushAll, stronglyConnected } from "@ts-lean/tsir"
import { CheckerPanicError, certain, bindingKind, SyntaxKind } from "../tsapi.ts"
import type { CheckerAdapter, Node, SourceFile, SymbolRef } from "../tsapi.ts"
import { comesAfter, SureEnds, unitsAt, type SureEnd } from "./failing-load.ts"
import { fileKinds } from "./file-kind.ts"
import { isOfNode } from "./node-modules.ts"
import { wrongRequires, type AskOutside, type StaticImport, type WrongRequire } from "./required-modules.ts"
import { isWrapper, same } from "./syntax-shape.ts"

/**
 * Which code runs before a value of another module exists (T-P6-543, EL-COMP-005 §2.1).
 *
 * A module runs after the modules it imports, but not where they import it in turn: of two modules on such a cycle, the one that is
 * reached first runs last. Each module of the program can be the first one that somebody loads. So for a module and each other module of
 * its cycle there is a way to load the program in which the first runs before the second has given its constants, classes and enums a
 * value. Under CommonJS a read gives `undefined` then; as ES modules the load fails.
 *
 * Whether a file loads another one is not always known: TypeScript drops an import that only types need, and a `require` in a function may
 * never run. So each load is possible or certain. The possible ones decide what a cycle is; only certain ones show that a file has run.
 *
 * Code that is not of the program loads files of it too: JavaScript of the project behind a declaration, and a package (T-P6-847). What it is seen to load is a
 * possible load of the file that imports it.
 */

/** A top-level statement, or one variable of it. */
export interface LoadedUnit {
  readonly key: string
  readonly file: SourceFile
  readonly statement: Node
  readonly node: Node
}

export interface EarlyRead {
  readonly at: Node
  /** What is read, and the file that gives it its value later. */
  readonly name: string
  readonly from: SourceFile
  /** The reader keeps what it got too early, so a read that comes later is wrong as well. */
  readonly isKept?: true
  /** The two files are on one cycle, so the reader runs first where `from` is the file that somebody loads first. */
  readonly isOnCycle?: true
  /** A load of that cycle that goes through code which is not of the program: the text of the import, and where it stands. */
  readonly through?: { readonly name: string; readonly at: Node }
}

export interface LoadedProgram<U extends LoadedUnit> {
  readonly adapter: CheckerAdapter
  readonly options: { readonly module?: number; readonly verbatimModuleSyntax?: boolean; readonly emitDecoratorMetadata?: boolean }
  /** By path in lower case. */
  readonly files: ReadonlyMap<string, SourceFile>
  readonly unitsOf: (file: SourceFile) => readonly U[]
  readonly unitOf: (file: SourceFile, declaration: Node) => U | undefined
  /** Of a unit whose value is made without running what it holds: the calls that only keep what they are given (T-P6-802). */
  readonly keepsIn?: (unit: U) => ((call: Node) => boolean) | undefined
  /** What the code behind an import that leads out of the program loads of it, by path in lower case, and whether it can load what nobody sees. */
  readonly loadsBack?: ((importer: string, name: string) => { readonly files: readonly string[]; readonly isOpen: boolean }) | undefined
  readonly required?: AskOutside | undefined
  /** Code that can load what nobody sees is taken to load each file of the program: what is read too early then rests on that it does not. These files of the program,
   * by path in lower case, have such code themselves, a text that is run for one; `loadsBack` says it of the code behind an import. */
  readonly unseen?: ReadonlySet<string> | undefined
}

/** Which kind of modules the files are, as far as the options and the names of the files show it. A program can have both. */
interface Kinds {
  /** All are ES modules: all imports of a module come before its code, and its functions exist before any code of the program runs. */
  readonly areEs: boolean
  /** All are CommonJS modules: a file runs its lines in turn, the imports too. */
  readonly areCommonJs: boolean
}

const keyOf = (file: SourceFile): string => file.fileName.toLowerCase()
const textOf = (node: Node | undefined): string | undefined => (node as unknown as { readonly text?: string } | undefined)?.text
const nameOf = (node: Node): Node | undefined => (node as unknown as { readonly name?: Node }).name
const has = (node: Node, kind: SyntaxKind): boolean => ((node as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).some((modifier) => modifier.kind === kind)
function children(node: Node): Node[] {
  const out: Node[] = []
  node.forEachChild((child) => {
    out.push(child)
  })
  return out
}

const withoutEnding = (path: string): string => path.replace(/\.[cm]?[jt]sx?$/, "")
/** The files that a `require` of `path`, which is no name of a package, can load. */
export const filesNamed = (files: ReadonlyMap<string, SourceFile>, path: string): readonly SourceFile[] => {
  const name = path.toLowerCase()
  return [...files].filter(([key]) => withoutEnding(key) === withoutEnding(name) || withoutEnding(key) === `${name}/index`).map(([, file]) => file)
}

export const isType = (node: Node): boolean =>
  (node.kind >= SyntaxKind.FirstTypeNode && node.kind <= SyntaxKind.LastTypeNode) || node.kind === SyntaxKind.InterfaceDeclaration || node.kind === SyntaxKind.TypeAliasDeclaration || has(node, SyntaxKind.DeclareKeyword)

/** Code that runs when somebody calls it. The static block of a class runs with the class. */
const FUNCTIONS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.FunctionDeclaration, SyntaxKind.FunctionExpression, SyntaxKind.ArrowFunction, SyntaxKind.MethodDeclaration, SyntaxKind.Constructor, SyntaxKind.GetAccessor, SyntaxKind.SetAccessor])
const isDeferred = (node: Node): boolean => FUNCTIONS.has(node.kind) || (node.kind === SyntaxKind.PropertyDeclaration && !has(node, SyntaxKind.StaticKeyword))
/** What runs where a member is made: its name, where that is computed, and what decorates it or a parameter of it. */
const runsWithMember = (member: Node): readonly Node[] =>
  children(member).flatMap((part) => (part.kind === SyntaxKind.ComputedPropertyName || part.kind === SyntaxKind.Decorator ? [part] : part.kind === SyntaxKind.Parameter ? children(part).filter(({ kind }) => kind === SyntaxKind.Decorator) : []))
/** A member that can run without a call that the source shows: `o.size`, `${o}`. */
const holdsMethod = (node: Node): boolean => node.kind === SyntaxKind.GetAccessor || node.kind === SyntaxKind.MethodDeclaration || children(node).some(holdsMethod)

function kindsOf(module: number | undefined, files: ReadonlyMap<string, SourceFile>): Kinds {
  const kinds = new Set([...files.values()].map(fileKinds(module)))
  return { areEs: kinds.size === 1 && kinds.has("es"), areCommonJs: kinds.size === 1 && kinds.has("commonjs") }
}

interface Load {
  readonly path: string
  /** Where it stands: CommonJS loads the file there. A `require` in a function runs wherever somebody calls it, and has -1. */
  readonly at: number
  readonly isCertain: boolean
  readonly through?: { readonly name: string; readonly at: Node }
}

/** The path of a file that the checker could not name: it can be any. */
const ANY = "?"

/** What a name stands for in the file that it is imported from. `name` is missing for the whole module. */
interface Handed extends Load {
  readonly name?: string
  /** `export default x` and `import x = A.x` take the value that is there when that statement runs, and keep it. */
  readonly copiedBy?: Node
}

interface Imports {
  /** The files that this one loads, in the order of its text. */
  readonly loads: readonly Load[]
  /** Where the last import stands, one of a package too. A `require` gives its value to a variable that has its place in this file. */
  readonly lastAt: number
  /** Where the last `import x = A.x` stands. Code above it finds no `x`. */
  readonly copiesUntil: number
  /** The file that the import of a name asks for. */
  readonly names: ReadonlyMap<string, Handed>
  /** The names of other files that it hands on, by the name that it gives them. */
  readonly handed: ReadonlyMap<string, Handed>
  /** The files whose names it hands on with `export *`. */
  readonly stars: readonly Load[]
  /** Where it hands on a name that no file of the program declares, one of a package or of Node; without a name `export *` from such code. */
  readonly fromOutside: readonly { readonly name?: string; readonly at: number }[]
  /** `export = …`, or code that names `module` or `exports`: it can put any value in the place of a name, at any time. */
  readonly isReplaced: boolean
  /** It waits, or it loads code that nobody read and that may wait. A module that waits lets the modules beside it run. */
  readonly waits: boolean
  /** It loads code that nobody read: of a package, or what no file was found for. */
  readonly isUnread: boolean
  /** Each import that stands in its text and that the compiler keeps. */
  readonly statics: readonly StaticImport[]
  /** The first `await` that runs while it is loaded. */
  readonly waitsAt: Node | undefined
}

interface ImportView {
  readonly isTypeOnly?: boolean
  readonly moduleSpecifier?: Node
  readonly moduleReference?: Node & { readonly expression?: Node }
  readonly importClause?: Node & { readonly isTypeOnly?: boolean; readonly phaseModifier?: SyntaxKind; readonly name?: Node; readonly namedBindings?: Node & { readonly elements?: readonly Node[] } }
  readonly exportClause?: Node & { readonly elements?: readonly Node[] }
}

/** The units whose value at load can depend on a value that does not exist yet, by key. */
export function earlyReads<U extends LoadedUnit>(program: LoadedProgram<U>): ReadonlyMap<string, EarlyRead> {
  const found = new Map<string, EarlyRead>()
  const imports = importsOfAll(program)
  const kinds = kindsOf(program.options.module, program.files)
  const hoists = kinds.areEs
  const handedOn = handedOnByValue(program)
  const cycles = stronglyConnected(imports.keys(), (key) => imports.get(key)!.loads.map(({ path }) => path))
  for (const cycle of cycles) {
    const lateFor = lateFiles(cycle, imports, hoists)
    const members = new Set(cycle)
    const through = cycle.flatMap((key) => imports.get(key)!.loads).find((load) => load.through !== undefined && members.has(load.path))?.through
    for (const key of cycle) {
      for (const unit of program.unitsOf(program.files.get(key)!)) {
        const { loads, lastAt, copiesUntil } = imports.get(key)!
        // Outside of a cycle only an import that stands below the code comes too late, and only CommonJS loads it there. A file can import itself.
        const hasAll = cycle.length < 2 && !loads.some(({ path }) => path === key) && (hoists || lastAt < unit.node.pos)
        if (hasAll && copiesUntil < unit.node.pos) continue
        const read = new Loading(program, kinds, imports, members, hasAll ? () => false : lateFor(key, unit.node.pos), handedOn, unit).read()
        if (read !== undefined) found.set(unit.key, cycle.length < 2 || !members.has(keyOf(read.from)) ? read : { ...read, isOnCycle: true, ...(through === undefined ? {} : { through }) })
      }
    }
  }
  const copies = copiedReads(program, imports, found)
  if (!hoists) for (const [key, read] of keptReads(program, imports, cycles)) found.set(key, read)
  for (const [key, read] of copies) found.set(key, read)
  return found
}

type IsLate = (file: string) => boolean

/** What is known of the order in which the files of a program run. Files are named by their path in lower case. */
export interface LoadOrder {
  /** All files are ES modules, by the options: every import comes before the code. */
  readonly areEs: boolean
  /** The files whose imports lead back to `file`, itself with them; none when it is on no cycle. */
  readonly cycleOf: (file: string) => ReadonlySet<string>
  /** Whether `file` can be without its values when the code at `pos` of `reader`, a file on a cycle, runs. `file` need not be on it. */
  readonly isLate: (reader: string, pos: number, file: string) => boolean
  /** Where the last import of the file stands, one of a package too; -1 without one. */
  readonly lastImportAt: (file: string) => number
  /** The files of the program that `file` can load, by any way, itself with them. */
  readonly loadedBy: (file: string) => readonly string[]
  /** Whether `file` itself loads code that is not of the program, nor a module of Node. */
  readonly loadsUnread: (file: string) => boolean
  /** The lines that hand on what `identifier` means in `reader`, a name that is imported or a member of the object of a module: imports, exports
   * from another file, and copies (`export default x`). Without `at` any code of the file can; `undefined`: no telling. */
  readonly linesTo: (reader: string, identifier: Node) => readonly { readonly path: string; readonly at?: number }[] | undefined
}

export function loadOrder<U extends LoadedUnit>(program: LoadedProgram<U>): LoadOrder {
  const imports = importsOfAll(program)
  const { areEs } = kindsOf(program.options.module, program.files)
  const none: ReadonlySet<string> = new Set()
  const cycles = new Map<string, { readonly members: ReadonlySet<string>; readonly lateFor: (reader: string, pos: number) => IsLate }>()
  for (const cycle of stronglyConnected(imports.keys(), (key) => imports.get(key)!.loads.map(({ path }) => path))) {
    if (cycle.length < 2 && !imports.get(cycle[0]!)!.loads.some(({ path }) => path === cycle[0])) continue
    const found = { members: new Set(cycle), lateFor: lateFiles(cycle, imports, areEs) }
    for (const key of cycle) cycles.set(key, found)
  }
  return {
    areEs,
    cycleOf: (file) => cycles.get(file)?.members ?? none,
    isLate: (reader, pos, file) => cycles.get(reader)?.lateFor(reader, pos)(file) === true,
    lastImportAt: (file) => imports.get(file)!.lastAt,
    loadedBy: (file) => runOrder(file, (key) => imports.get(key)!.loads.map(({ path }) => path)),
    loadsUnread: (file) => imports.get(file)!.isUnread,
    linesTo: (reader, identifier) => {
      const lines: { readonly path: string; readonly at?: number }[] = []
      const end = onTheWay(program.adapter, imports, reader, identifier, objectOf(identifier), (path, way) => {
        // A copy has the later one of its own line and of the import that it copies.
        lines.push({ path, at: way.at })
        if (imports.get(way.path)?.isReplaced === true) lines.push({ path: way.path })
        return false
      }, (path, name) => pushAll(lines, imports.get(path)!.fromOutside.filter((line) => line.name === undefined || line.name === name).map(({ at }) => ({ path, at }))))
      return end === undefined ? lines : undefined
    },
  }
}

const importsOfAll = <U extends LoadedUnit>(program: LoadedProgram<U>): ReadonlyMap<string, Imports> => new Map([...program.files].map(([key, file]) => [key, importsOf(program, file)] as const))

/** Why a file never loads: the place where its loading surely ends, or the one where the checker had no answer. */
export type NeverLoads = (SureEnd & { readonly isUnknown?: true; readonly by?: undefined }) | (WrongRequire & { readonly isUnknown?: undefined })

/** The files whose loading surely ends with an error (T-P6-640, T-P6-847): by their own code, in whatever order the program is loaded, by a file that they
 * surely load, or in a cycle whose files fail whichever of them is loaded first. */
export function filesThatNeverLoad<U extends LoadedUnit>(program: LoadedProgram<U>): ReadonlyMap<string, NeverLoads> {
  const never = new Map<string, NeverLoads>()
  const { adapter, files, options } = program
  const kindOf = fileKinds(options.module)
  const isEs = (file: SourceFile): boolean => kindOf(file) === "es"
  const ends = new SureEnds(adapter, files, isEs)
  const firstEnd = (file: SourceFile, isUnset: (declaration: Node, unit: Node) => boolean): NeverLoads | undefined => {
    for (const unit of unitsAt(file)) {
      try {
        const end = ends.endOf(unit, (declaration) => isUnset(declaration, unit))
        if (end !== undefined) return end
      } catch (error) {
        if (!(error instanceof CheckerPanicError)) throw error
        return { at: unit, isUnknown: true }
      }
    }
    return undefined
  }
  for (const [key, file] of files) {
    const end = firstEnd(file, comesAfter)
    if (end !== undefined) never.set(key, end)
  }
  const imports = importsOfAll(program)
  const loadsOf = (key: string): readonly string[] => imports.get(key)!.loads.map(({ path }) => path)
  for (const cycle of stronglyConnected(imports.keys(), loadsOf)) {
    if (cycle.length < 2 || cycle.some((key) => never.has(key) || !isEs(files.get(key)!))) continue
    const isKnown = runOrder(cycle[0]!, loadsOf).every((key) => !imports.get(key)!.waits && imports.get(key)!.loads.every(({ isCertain }) => isCertain))
    if (!isKnown) continue
    // None of these files ends at a value of its own, or it would be known by now.
    const members = new Set(cycle)
    const failing: NeverLoads[] = []
    for (const entry of cycle) {
      const order = runOrder(entry, loadsOf).filter((key) => members.has(key))
      const place = new Map(order.map((key, at) => [key, at] as const))
      const end = order.map((key) => firstEnd(files.get(key)!, (declaration) => (place.get(keyOf(declaration.getSourceFile() as SourceFile)) ?? -1) > place.get(key)!)).find((found) => found !== undefined)
      if (end === undefined) break
      failing.push(end)
    }
    if (failing.length === cycle.length) cycle.forEach((key, at) => never.set(key, failing[at]!))
  }
  const wrong = wrongRequires({ files, kindOf, importsOf: (path) => imports.get(path)!.statics, loadsOf: (path) => imports.get(path)!.loads.flatMap(({ path: next, at }) => (at === -1 ? [] : [next])), waitsAt: (path) => imports.get(path)!.waitsAt, isOfNode, outside: program.required })
  // An import runs before the lines of its file.
  for (const [key, found] of wrong) never.set(key, found)
  if (never.size === 0) return never
  const loaders = new Map<string, string[]>()
  for (const [key, { loads }] of imports) for (const { path, isCertain } of loads) if (isCertain) loaders.set(path, [...(loaders.get(path) ?? []), key])
  // A map grows while it is walked.
  for (const [key, at] of never) for (const loader of loaders.get(key) ?? []) if (!never.has(loader)) never.set(loader, at)
  return never
}

/** Whether a file can still be without its values when the code at `pos` of the file `reader` runs. */
function lateFiles(cycle: readonly string[], imports: ReadonlyMap<string, Imports>, hoists: boolean): (reader: string, pos: number) => IsLate {
  const members = new Set(cycle)
  const loads = (key: string): readonly string[] => imports.get(key)!.loads.map(({ path }) => path)
  const orders = cycle.map((entry) => new Map(runOrder(entry, loads).map((key, at) => [key, at] as const)))
  const isKnown = [...orders[0]!.keys()].every((key) => !imports.get(key)!.waits && imports.get(key)!.loads.every(({ isCertain }) => isCertain))
  return (reader, pos) => {
    const own = imports.get(reader)!.loads.filter(({ at }) => hoists || at < pos)
    if (isKnown && own.length === imports.get(reader)!.loads.length) {
      // Each file of the cycle can be the first one that is loaded. The rest of the way is known then. A member that is loaded first runs last.
      return (file) => orders.some((order) => (order.get(file) ?? order.size) > order.get(reader)!)
    }
    // A member of the cycle may have got nowhere yet. What the reader loads without going through one has run.
    const ready = new Set<string>()
    const open = [...own]
    for (let next = open.pop(); next !== undefined; next = open.pop()) {
      if (!next.isCertain || members.has(next.path) || ready.has(next.path)) continue
      ready.add(next.path)
      pushAll(open, imports.get(next.path)!.loads)
    }
    return (file) => !ready.has(file)
  }
}

/** The files in the order in which their code runs, when `entry` is loaded first. */
function runOrder(entry: string, loads: (key: string) => readonly string[]): string[] {
  const seen = new Set([entry])
  const order: string[] = []
  const open = [{ key: entry, next: loads(entry)[Symbol.iterator]() }]
  for (let at = open.at(-1); at !== undefined; at = open.at(-1)) {
    const { done, value } = at.next.next()
    if (done === true) {
      order.push(at.key)
      open.pop()
    } else if (!seen.has(value)) {
      seen.add(value)
      open.push({ key: value, next: loads(value)[Symbol.iterator]() })
    }
  }
  return order
}

const DEFAULT: ReadonlySet<string> = new Set(["default"])
const isDefault = (name: string): boolean => DEFAULT.has(name)

/** What the file loads while it runs. An import that only types need is none, unless the project keeps it. */
function importsOf<U extends LoadedUnit>({ adapter, options, files, loadsBack, unseen }: LoadedProgram<U>, file: SourceFile): Imports {
  const loads: Load[] = []
  /** What code outside of the program loads of it, when an import at `node` loads that code. */
  const bringBack = (name: string, node: Node, at: number): void => {
    const back = loadsBack?.(file.fileName, name)
    if (back === undefined) return
    const through = { name, at: node }
    pushAll(loads, (back.isOpen && unseen !== undefined ? [...files.keys()] : back.files).map((path) => ({ path, at, isCertain: false, through })))
  }
  const names = new Map<string, Handed>()
  const handed = new Map<string, Handed>()
  const own: { readonly name: string; readonly local: string }[] = []
  /** The statements that copy: `import x = A.x` gives the name to this file, `export default A.x` to the others. */
  const copies: { readonly by: Node; readonly from: readonly string[]; readonly alias?: string }[] = []
  const stars: Load[] = []
  const fromOutside: { readonly name?: string; readonly at: number }[] = []
  /** The names of this file that come from outside the program. */
  const outside = new Map<string, number>()
  let isReplaced = false
  let isUnread = false
  let lastAt = -1
  const statics: StaticImport[] = []
  const asks = (at: Node, found: Load | undefined, takes: StaticImport["takes"], isRequire = false): void => {
    statics.push({ ...(found === undefined || found.path === ANY ? {} : { path: found.path }), name: textOf(at) ?? "", at, takes, isRequire })
  }
  const load = (specifier: Node, at: number, isCertain: boolean): Load | undefined => {
    lastAt = Math.max(lastAt, at)
    try {
      const symbol = certain(() => adapter.symbolAt(specifier))
      const path = symbol === undefined ? undefined : adapter.declarationPaths(symbol)[0]?.toLowerCase()
      if (path === undefined || !files.has(path)) {
        if (!isOfNode(textOf(specifier) ?? "")) {
          isUnread = true
          bringBack(textOf(specifier) ?? "", specifier, at)
        }
        return undefined
      }
      const found = { path, at, isCertain }
      loads.push(found)
      return found
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      pushAll(loads, [...files.keys()].map((path) => ({ path, at, isCertain: false })))
      return { path: ANY, at, isCertain: false }
    }
  }
  // Node runs a JavaScript file as it is, and TypeScript drops no import of one.
  const isKept = options.verbatimModuleSyntax === true || /\.[cm]?jsx?$/i.test(file.fileName)
  // An element of JSX uses a name that it does not show.
  const isAnyUsed = options.emitDecoratorMetadata === true || /\.tsx$/i.test(file.fileName)
  let used: ReadonlyMap<string, readonly Node[]> | undefined
  const usesOf = (node: Node): readonly Node[] => (used ??= namesUsed(file)).get(textOf(nameOf(node)) ?? "") ?? []
  for (const statement of children(file)) {
    const at = statement.pos
    const { isTypeOnly, moduleSpecifier, moduleReference, importClause: clause, exportClause } = statement as unknown as ImportView
    if (statement.kind === SyntaxKind.ExportAssignment) {
      const { isExportEquals, expression } = statement as unknown as { readonly isExportEquals?: boolean; readonly expression: Node }
      if (isExportEquals === true) isReplaced = true
      else copies.push({ by: statement, from: namesOf(innerOf(expression)) })
    }
    if (isTypeOnly === true || clause?.isTypeOnly === true || clause?.phaseModifier === SyntaxKind.TypeKeyword) continue
    if (statement.kind === SyntaxKind.ImportDeclaration) {
      const bindings = clause?.namedBindings
      const taken = [...(clause?.name === undefined ? [] : [clause]), ...(bindings === undefined ? [] : (bindings.elements ?? [bindings]))].filter((node) => (node as unknown as ImportView).isTypeOnly !== true)
      if (clause !== undefined && !isKept && !isAnyUsed && !taken.some((node) => usesOf(node).length > 0)) continue
      const found = load(moduleSpecifier!, at, clause === undefined || isKept || taken.some((node) => usesOf(node).some((use) => isValueOf(adapter, node, use))))
      asks(moduleSpecifier!, found, taken.length === 0 ? "nothing" : taken.some((node) => node === clause || node === bindings || isDefault(originalOf(node))) ? "whole" : "names")
      if (found === undefined) for (const node of taken) outside.set(textOf(nameOf(node))!, at)
      else for (const node of taken) names.set(textOf(nameOf(node))!, { ...found, ...(node === bindings ? {} : { name: node === clause ? "default" : originalOf(node) }) })
    } else if (statement.kind === SyntaxKind.ImportEqualsDeclaration) {
      if (has(statement, SyntaxKind.ExportKeyword)) own.push({ name: textOf(nameOf(statement))!, local: textOf(nameOf(statement))! })
      if (moduleReference?.kind !== SyntaxKind.ExternalModuleReference) {
        copies.push({ by: statement, from: namesOf(moduleReference!), alias: textOf(nameOf(statement))! })
        continue
      }
      const found = load(moduleReference.expression!, at, isKept || usesOf(statement).some((use) => isValueOf(adapter, statement, use)))
      asks(moduleReference.expression!, found, "names", true)
      if (found === undefined) outside.set(textOf(nameOf(statement))!, at)
      else names.set(textOf(nameOf(statement))!, found)
    } else if (statement.kind === SyntaxKind.ExportDeclaration && moduleSpecifier !== undefined) {
      const elements = exportClause?.elements
      if (!isKept && elements !== undefined && !elements.some((element) => (element as unknown as ImportView).isTypeOnly !== true && !namesOnlyType(adapter, element))) continue
      const found = load(moduleSpecifier, at, isKept || elements === undefined || elements.some((element) => (element as unknown as ImportView).isTypeOnly !== true && isValue(declarationsAt(adapter, nameOf(element)!))))
      asks(moduleSpecifier, found, exportClause !== undefined && (elements === undefined || elements.some((element) => isDefault(originalOf(element)))) ? "whole" : "names")
      if (found === undefined) pushAll(fromOutside, exportClause === undefined ? [{ at }] : (elements ?? [exportClause]).map((node) => ({ name: textOf(nameOf(node))!, at })))
      if (found !== undefined && exportClause === undefined) stars.push(found)
      // `export * as inner from` has one name, for the whole module.
      if (found !== undefined && exportClause !== undefined) for (const node of elements ?? [exportClause]) handed.set(textOf(nameOf(node))!, { ...found, ...(elements === undefined ? {} : { name: originalOf(node) }) })
    } else if (statement.kind === SyntaxKind.ExportDeclaration) {
      for (const node of exportClause?.elements ?? []) own.push({ name: textOf(nameOf(node))!, local: originalOf(node) })
    }
  }
  // In the order of the file: what stands above the alias that it copies finds no name, and is a copy of what the file declares further below.
  for (const { by, from: [first, member, ...more], alias } of copies) {
    const from = names.get(first ?? "")
    // The way of a member of what has a name itself is not followed: it can be any.
    const way = member === undefined ? {} : more.length > 0 || from?.name !== undefined ? { path: ANY } : { name: member }
    // What the file declares itself has no further way.
    const copy = from === undefined ? { path: keyOf(file), at: by.pos, isCertain: true, copiedBy: by } : { ...from, ...way, at: Math.max(from.at, by.pos), copiedBy: by }
    if (alias === undefined) handed.set("default", copy)
    else names.set(alias, copy)
  }
  // TypeScript hands an imported name on where the import stands.
  for (const { name, local } of own) {
    const from = names.get(local)
    if (from !== undefined) handed.set(name, from)
    const at = outside.get(local)
    if (at !== undefined) fromOutside.push({ name, at })
  }
  const { asked, waitsAt } = requiresOf(file)
  for (const { argument, at } of asked) {
    // The checker resolves no name in a `require` (T-P6-539).
    const name = textOf(argument)
    const asks = name === undefined ? [...files.values()] : /^[./]/.test(name) ? filesNamed(files, resolve(dirname(file.fileName), name)) : []
    pushAll(loads, asks.map((asked) => ({ path: keyOf(asked), at, isCertain: false })))
    if (name !== undefined && asks.length === 0 && !isOfNode(name)) bringBack(name, argument!, at)
    if (name !== undefined && at !== -1) pushAll(statics, (asks.length === 0 ? [undefined] : asks).map((found) => ({ ...(found === undefined ? {} : { path: keyOf(found) }), name, at: argument!, takes: "whole", isRequire: true })))
  }
  if (unseen?.has(keyOf(file)) === true) pushAll(loads, [...files.keys()].map((path) => ({ path, at: 0, isCertain: false })))
  if (writesExports(adapter, file)) isReplaced = true
  const copiesUntil = copies.reduce((last, { by, alias }) => (alias === undefined ? last : Math.max(last, by.pos)), -1)
  return { loads, lastAt, copiesUntil, names, handed, stars, fromOutside, isReplaced, waits: waitsAt !== undefined || isUnread, isUnread, statics, waitsAt }
}

/** `["A", "b", "c"]` of `A.b.c`, in an `import x = A.b.c` or an `export default A.b.c`; none of any other code. */
function namesOf(node: Node): readonly string[] {
  if (node.kind === SyntaxKind.Identifier) return [textOf(node)!]
  const { left, right, expression, name } = node as unknown as { readonly left?: Node; readonly right?: Node; readonly expression?: Node; readonly name?: Node }
  const [before, last] = node.kind === SyntaxKind.QualifiedName ? [left!, right!] : node.kind === SyntaxKind.PropertyAccessExpression ? [innerOf(expression!), name!] : []
  const names = before === undefined ? [] : namesOf(before)
  return names.length === 0 ? [] : [...names, textOf(last)!]
}

/** What stands before `.x`, where the name `x` is the member of something. */
function objectOf(node: Node): Node | undefined {
  const parent = node.parent as (Node & { readonly expression?: Node; readonly name?: Node; readonly left?: Node; readonly right?: Node }) | undefined
  if (parent?.kind === SyntaxKind.QualifiedName) return same(parent.right, node) ? parent.left : undefined
  return parent?.kind === SyntaxKind.PropertyAccessExpression && same(parent.name, node) ? parent.expression : undefined
}

/** `a` of `a as b`. */
const originalOf = (node: Node): string => textOf((node as unknown as { readonly propertyName?: Node }).propertyName ?? nameOf(node))!

/** The declarations of what a name stands for; none where the checker does not say. */
function declarationsAt(adapter: CheckerAdapter, name: Node): readonly Node[] {
  try {
    const symbol = certain(() => (name.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? adapter.shorthandValueSymbol(name.parent) : adapter.symbolAt(name)))
    return symbol === undefined ? [] : certain(() => adapter.declarationsOf(adapter.canonicalSymbol(symbol)))
  } catch (error) {
    if (!(error instanceof CheckerPanicError)) throw error
    return []
  }
}

const IMPORTED: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ImportSpecifier, SyntaxKind.ImportClause, SyntaxKind.NamespaceImport, SyntaxKind.ImportEqualsDeclaration])
const VALUES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.VariableDeclaration, SyntaxKind.BindingElement, SyntaxKind.FunctionDeclaration, SyntaxKind.ClassDeclaration, SyntaxKind.EnumDeclaration, SyntaxKind.ExportAssignment])
/** TypeScript writes the value of a `const enum` in its place, and needs no import for it. */
const isValue = (declarations: readonly Node[]): boolean => declarations.some((node) => VALUES.has(node.kind) && !has(node, SyntaxKind.ConstKeyword))

/** Whether the code at `use` surely needs what the import `binding` gives, so that TypeScript keeps the import. In doubt it does not. */
function isValueOf(adapter: CheckerAdapter, binding: Node, use: Node): boolean {
  const target = declarationsAt(adapter, nameOf(binding)!)
  const used = declarationsAt(adapter, use)
  if (target.length === 0 || !used.some((declaration) => same(declaration, target[0]))) return false
  if (target[0]!.kind !== SyntaxKind.SourceFile) return isValue(target)
  const parent = use.parent as (Node & { readonly expression?: Node; readonly name?: Node }) | undefined
  if (parent?.kind === SyntaxKind.PropertyAccessExpression) return same(parent.expression, use) && isValue(declarationsAt(adapter, parent.name!))
  // The object of a module is a value; only on the way to a member can a type or a `const enum` be all that is meant.
  return parent !== undefined && parent.kind !== SyntaxKind.ElementAccessExpression && parent.kind !== SyntaxKind.QualifiedName && !isWrapper(parent)
}

function namesOnlyType(adapter: CheckerAdapter, element: Node): boolean {
  try {
    const symbol = certain(() => adapter.symbolAt(nameOf(element)!))
    const declarations = symbol === undefined ? [] : certain(() => adapter.declarationsOf(adapter.canonicalSymbol(symbol)))
    return declarations.length > 0 && declarations.every(({ kind }) => kind === SyntaxKind.InterfaceDeclaration || kind === SyntaxKind.TypeAliasDeclaration)
  } catch (error) {
    if (!(error instanceof CheckerPanicError)) throw error
    return false
  }
}

/** Whether the code names the variables `module` or `exports` that CommonJS gives each file, or `this`, which is `exports` outside of functions. */
function writesExports(adapter: CheckerAdapter, file: SourceFile): boolean {
  if (!/\b(?:module|exports|this)\b|\\/.test((file as unknown as { readonly text?: string }).text ?? "")) return false
  if (children(file).some(hasFileThis)) return true
  const names = namesUsed(file)
  return ["module", "exports"].some((name) => (names.get(name) ?? []).some((node) => {
    const parent = node.parent as (Node & { readonly name?: Node }) | undefined
    if (parent !== undefined && parent.kind !== SyntaxKind.ShorthandPropertyAssignment && same(parent.name, node)) return false
    return !declarationsAt(adapter, node).some((declaration) => LOCALS.has(declaration.kind) && !isOfFile(declaration))
  }))
}

/** `this` of the file: an arrow function has it too, and what computes the name of a member. */
function hasFileThis(node: Node): boolean {
  return node.kind === SyntaxKind.ThisKeyword || children(node).some((child) => hasSameThis(node, child) && hasFileThis(child))
}
/** Whether `this` in `child` is the one of the code around `node`, its parent. */
export function hasSameThis(node: Node, child: Node): boolean {
  const isOwn = node.kind !== SyntaxKind.ArrowFunction && (FUNCTIONS.has(node.kind) || node.kind === SyntaxKind.PropertyDeclaration || node.kind === SyntaxKind.ClassStaticBlockDeclaration)
  return !isOwn || child.kind === SyntaxKind.ComputedPropertyName || child.kind === SyntaxKind.Decorator
}

const LOCALS: ReadonlySet<SyntaxKind> = new Set([...VALUES, ...IMPORTED, SyntaxKind.Parameter])
/** Whether a variable is the one that CommonJS gives the file: a `declare` only tells its type, and a `var` outside of functions is the same one. */
export function isOfFile(declaration: Node): boolean {
  let isVar = false
  for (let at: Node | undefined = declaration; at !== undefined; at = at.parent) {
    if (has(at, SyntaxKind.DeclareKeyword)) return true
    if (FUNCTIONS.has(at.kind) || at.kind === SyntaxKind.ClassStaticBlockDeclaration) return false
    if (at.kind === SyntaxKind.VariableDeclarationList) isVar = bindingKind(at) === "var"
  }
  return isVar
}

/** The names that the code of the file uses as values, an `export { x }` with them, and where: possibly, for a member and a parameter can
 * have such a name too. */
function namesUsed(file: SourceFile): ReadonlyMap<string, readonly Node[]> {
  const names = new Map<string, Node[]>()
  const queue = children(file)
  for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
    if (isType(node) || node.kind === SyntaxKind.ImportDeclaration || isImplements(node)) continue
    if (node.kind === SyntaxKind.ImportEqualsDeclaration && !has(node, SyntaxKind.ExportKeyword)) {
      const reference = (node as unknown as ImportView).moduleReference
      if (reference?.kind !== SyntaxKind.ExternalModuleReference) queue.push(reference!)
      continue
    }
    if (node.kind === SyntaxKind.Identifier) {
      const uses = names.get(textOf(node)!)
      if (uses === undefined) names.set(textOf(node)!, [node])
      else uses.push(node)
    }
    pushAll(queue, children(node))
  }
  return names
}

const isImplements = (node: Node): boolean => node.kind === SyntaxKind.HeritageClause && (node as unknown as { readonly token?: SyntaxKind }).token === SyntaxKind.ImplementsKeyword

/** The functions that a file hands on as the value of `export default f` or `export = f`: they are there when that statement has run. */
function handedOnByValue<U extends LoadedUnit>({ adapter, files, unitOf }: LoadedProgram<U>): ReadonlySet<string> {
  const keys = new Set<string>()
  for (const file of files.values()) {
    for (const statement of children(file)) {
      if (statement.kind !== SyntaxKind.ExportAssignment) continue
      const name = innerOf((statement as unknown as { readonly expression: Node }).expression)
      if (name.kind !== SyntaxKind.Identifier) continue
      for (const declaration of declarationsAt(adapter, name)) {
        const from = declaration.getSourceFile() as SourceFile
        const unit = files.has(keyOf(from)) ? unitOf(from, declaration) : undefined
        if (unit !== undefined) keys.add(unit.key)
      }
    }
  }
  return keys
}

/** The units that name what CommonJS copied too early (T-P6-543). `export *` copies the names that the other file has at that moment, and a file
 * with `export =` puts another object in the place of the one that the files of its cycle may have already. No later read is right then. */
function keptReads<U extends LoadedUnit>(program: LoadedProgram<U>, imports: ReadonlyMap<string, Imports>, cycles: readonly (readonly string[])[]): ReadonlyMap<string, EarlyRead> {
  const { adapter, files, unitsOf } = program
  const found = new Map<string, EarlyRead>()
  const cycleOf = new Map(cycles.filter((cycle) => cycle.length > 1).flatMap((cycle) => cycle.map((key) => [key, cycle] as const)))
  const inCycle = (a: string, b: string): boolean => cycleOf.get(a) !== undefined && cycleOf.get(a) === cycleOf.get(b)
  const wrong = [...imports].filter(([key, { stars, isReplaced }]) => cycleOf.has(key) && (isReplaced || stars.length > 0)).map(([key]) => key)
  if (wrong.length === 0) return found
  const reaching = new Map<string, boolean>()
  const reaches = (key: string): boolean => {
    const known = reaching.get(key)
    if (known !== undefined) return known
    const order = runOrder(key, (next) => imports.get(next)!.loads.map(({ path }) => path))
    const answer = wrong.some((file) => order.includes(file))
    reaching.set(key, answer)
    return answer
  }
  for (const [key, file] of files) {
    const { names } = imports.get(key)!
    for (const unit of unitsOf(file)) {
      if (unit.statement.kind === SyntaxKind.ImportDeclaration || isType(unit.statement)) continue
      const queue = [unit.node]
      for (let node = queue.pop(); node !== undefined && !found.has(unit.key); node = queue.pop()) {
        if (isType(node)) continue
        pushAll(queue, children(node))
        if (node.kind !== SyntaxKind.Identifier) continue
        const parent = node.parent as (Node & { readonly expression?: Node; readonly name?: Node }) | undefined
        const isMember = parent?.kind === SyntaxKind.PropertyAccessExpression && same(parent.name, node)
        const asked = names.get(textOf(firstOf(isMember ? parent!.expression! : node)) ?? "")
        if (asked === undefined) continue
        if (asked.path === ANY) {
          found.set(unit.key, { at: node, name: textOf(node)!, from: file, isKept: true })
          continue
        }
        const from = declarationsAt(adapter, node)[0]?.getSourceFile() as SourceFile | undefined
        // The object of a module shows every name that it has.
        const isWhole = parent?.kind !== SyntaxKind.PropertyAccessExpression && declarationsAt(adapter, node).some(({ kind }) => kind === SyntaxKind.SourceFile)
        const isOwn = !isWhole && from !== undefined && keyOf(from) === asked.path
        if ((imports.get(asked.path)!.isReplaced && inCycle(key, asked.path)) || (!isOwn && reaches(asked.path))) found.set(unit.key, { at: node, name: textOf(node)!, from: from ?? files.get(asked.path)!, isKept: true })
      }
    }
  }
  return found
}

/** The first file between an imported name, or a member of the object of a module, and its declaration that hands it on in a way `isAsked`.
 * `isLost` gets each file on the way that neither declares the name nor has it from a file of the program by its name. */
function onTheWay(adapter: CheckerAdapter, imports: ReadonlyMap<string, Imports>, reader: string, identifier: Node, object: Node | undefined, isAsked: (path: string, way: Handed) => boolean, isLost?: (path: string, name: string) => void): string | undefined {
  const sources = (node: Node): readonly string[] => {
    const symbol = certain(() => (node.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? adapter.shorthandValueSymbol(node.parent) : adapter.symbolAt(node)))
    return symbol === undefined ? [] : certain(() => adapter.declarationsOf(adapter.canonicalSymbol(symbol))).map((declaration) => keyOf(declaration.getSourceFile() as SourceFile))
  }
  const name = textOf(identifier)!
  const from = imports.get(reader)!.names.get(name)
  if (object === undefined && from === undefined) return undefined
  const declared = new Set(sources(identifier))
  if (object === undefined && isAsked(reader, from!)) return reader
  const open: { readonly path: string; readonly name?: string }[] = object === undefined ? [from!] : sources(innerOf(object)).map((path) => ({ path, name }))
  const seen = new Set<string>()
  for (let at = open.pop(); at !== undefined; at = open.pop()) {
    const { path, name: wanted } = at
    if (path === ANY) return path
    const file = imports.get(path)
    if (wanted === undefined || file === undefined || seen.has(`${path} ${wanted}`)) continue
    seen.add(`${path} ${wanted}`)
    const next = file.handed.get(wanted)
    // The name can come from any `export *` of a file that neither declares it nor names it.
    const ways = next !== undefined ? [next] : declared.has(path) ? [] : file.stars.map((star) => ({ ...star, name: wanted }))
    if (next === undefined && !declared.has(path)) isLost?.(path, wanted)
    if (ways.some((way) => isAsked(path, way))) return path
    pushAll(open, ways)
  }
  return undefined
}

/** The units that name what an `export default x` or an `import x = A.x` copied too early, `found` having that statement. No later read is right then. */
function copiedReads<U extends LoadedUnit>({ adapter, files, unitsOf }: LoadedProgram<U>, imports: ReadonlyMap<string, Imports>, found: ReadonlyMap<string, EarlyRead>): ReadonlyMap<string, EarlyRead> {
  const wrong = new Set([...files.values()].flatMap((file) => unitsOf(file).filter(({ key, statement }) => (statement.kind === SyntaxKind.ExportAssignment || statement.kind === SyntaxKind.ImportEqualsDeclaration) && found.has(key)).map(({ statement }) => statement)))
  const kept = new Map<string, EarlyRead>()
  if (wrong.size === 0) return kept
  for (const [key, file] of files) {
    for (const unit of unitsOf(file)) {
      if (unit.statement.kind === SyntaxKind.ImportDeclaration || isType(unit.statement)) continue
      const queue = [unit.node]
      for (let node = queue.pop(); node !== undefined && !kept.has(unit.key); node = queue.pop()) {
        if (isType(node)) continue
        pushAll(queue, children(node))
        if (node.kind !== SyntaxKind.Identifier) continue
        const from = wayOrAny(() => onTheWay(adapter, imports, key, node!, objectOf(node!), (_, { copiedBy }) => copiedBy !== undefined && wrong.has(copiedBy)))
        if (from !== undefined) kept.set(unit.key, { at: node, name: textOf(node)!, from: files.get(from) ?? file, isKept: true })
      }
    }
  }
  return kept
}

function wayOrAny(find: () => string | undefined): string | undefined {
  try {
    return find()
  } catch (error) {
    if (!(error instanceof CheckerPanicError)) throw error
    return ANY
  }
}

/** The name that a chain of members begins with. */
function firstOf(node: Node): Node {
  const at = innerOf(node)
  return at.kind === SyntaxKind.PropertyAccessExpression ? firstOf((at as unknown as { readonly expression: Node }).expression) : at
}

/** The names that `require` asks for, wherever it is called, and whether the file waits (`await` outside a function). `import()` is no
 * such load: the file it asks for runs after this one, or waits for it. */
function requiresOf(file: SourceFile): { readonly asked: readonly { readonly argument: Node | undefined; readonly at: number }[]; readonly waitsAt: Node | undefined } {
  const asked: { readonly argument: Node | undefined; readonly at: number }[] = []
  let waitsAt: Node | undefined
  if (!/\bawait\b|\brequire\b|\\/.test((file as unknown as { readonly text?: string }).text ?? "")) return { asked, waitsAt }
  const queue = children(file).map((node) => ({ node, isLater: false }))
  // From the last node to the first, so the first `await` stays.
  for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
    const { node } = at
    const { isLater } = at
    if (!isLater && (node.kind === SyntaxKind.AwaitExpression || (node.kind === SyntaxKind.VariableDeclarationList && bindingKind(node) === "awaitUsing") || (node as unknown as { readonly awaitModifier?: Node }).awaitModifier !== undefined)) waitsAt = node
    if (node.kind === SyntaxKind.CallExpression) {
      const { expression, arguments: args } = node as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
      if (textOf(innerOf(expression)) === "require") asked.push({ argument: args[0], at: isLater ? -1 : node.pos })
    }
    pushAll(queue, children(node).map((child) => ({ node: child, isLater: isLater || isDeferred(node) })))
    if (!isLater && isDeferred(node)) pushAll(queue, runsWithMember(node).map((child) => ({ node: child, isLater })))
  }
  return { asked, waitsAt }
}

/** The code that runs while one unit loads. */
class Loading<U extends LoadedUnit> {
  private readonly program: LoadedProgram<U>
  private readonly kinds: Kinds
  private readonly imports: ReadonlyMap<string, Imports>
  private readonly cycle: ReadonlySet<string>
  private readonly isLate: IsLate
  private readonly handedOn: ReadonlySet<string>
  private readonly unit: U
  private readonly home: string
  private readonly keeps: ((call: Node) => boolean) | undefined
  /** The units that are called, all of whose code can run, and whether the way to one left the file. */
  private readonly open: { readonly unit: U; readonly isAway: boolean }[] = []
  private readonly seen = new Set<string>()

  constructor(program: LoadedProgram<U>, kinds: Kinds, imports: ReadonlyMap<string, Imports>, cycle: ReadonlySet<string>, isLate: IsLate, handedOn: ReadonlySet<string>, unit: U) {
    this.program = program
    this.kinds = kinds
    this.imports = imports
    this.cycle = cycle
    this.isLate = isLate
    this.handedOn = handedOn
    this.unit = unit
    this.home = keyOf(unit.file)
    this.keeps = program.keepsIn?.(unit)
  }

  /** The first value the unit reads too early. */
  read(): EarlyRead | undefined {
    const { statement, node } = this.unit
    if (statement.kind === SyntaxKind.ImportDeclaration || (statement as unknown as ImportView).moduleReference?.kind === SyntaxKind.ExternalModuleReference || statement.kind === SyntaxKind.ExportDeclaration || isType(statement)) return undefined
    try {
      let read = this.inCode(this.unit, false, false)
      for (let next = this.open.pop(); read === undefined && next !== undefined; next = this.open.pop()) read = this.inCode(next.unit, true, next.isAway)
      return read
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      return { at: node, name: "a name that the checker cannot resolve", from: this.unit.file }
    }
  }

  /** `runsAll`: the functions in it run too, for the code is called, or what it holds is handed to a call. */
  private inCode(unit: U, runsAll: boolean, isAway: boolean): EarlyRead | undefined {
    const queue = [{ node: unit.node, runsAll }]
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      const { node } = at
      if (isType(node)) continue
      if (!at.runsAll && isDeferred(node)) {
        pushAll(queue, runsWithMember(node).map((child) => ({ node: child, runsAll: false })))
        continue
      }
      if (node.kind === SyntaxKind.Identifier) {
        const read = this.inName(node, at.runsAll, unit, isAway)
        if (read !== undefined) return read
        continue
      }
      const isCall = node.kind === SyntaxKind.CallExpression || node.kind === SyntaxKind.NewExpression || node.kind === SyntaxKind.TaggedTemplateExpression || node.kind === SyntaxKind.Decorator
      const runsAll = (at.runsAll || isCall) && !(this.keeps !== undefined && node.kind === SyntaxKind.CallExpression && this.keeps(node))
      pushAll(queue, children(node).reverse().map((child) => ({ node: child, runsAll })))
    }
    return undefined
  }

  private inName(identifier: Node, isCalled: boolean, unit: U, wasAway: boolean): EarlyRead | undefined {
    const { adapter, files } = this.program
    const parent = identifier.parent as (Node & { readonly expression?: Node; readonly name?: Node }) | undefined
    if (parent?.kind === SyntaxKind.ImportEqualsDeclaration && same(parent.name, identifier)) return undefined
    const object = objectOf(identifier)
    const isMember = object !== undefined
    const symbol = certain(() => (parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? adapter.shorthandValueSymbol(parent) : adapter.symbolAt(identifier)))
    if (symbol === undefined) return undefined
    if (!isMember && !this.kinds.areEs && !this.isBound(symbol, unit)) return { at: identifier, name: textOf(identifier)!, from: unit.file }
    const hander = this.lateHander(identifier, object, unit)
    if (hander !== undefined) return { at: identifier, name: textOf(identifier)!, from: files.get(hander) ?? unit.file }
    for (const declaration of certain(() => adapter.declarationsOf(adapter.canonicalSymbol(symbol), (path) => files.has(path.toLowerCase())))) {
      const from = declaration.getSourceFile() as SourceFile
      const file = keyOf(from)
      if (declaration.kind === SyntaxKind.SourceFile) {
        // The object of a module. A member that is read there is looked at by its own name.
        if (((parent?.kind !== SyntaxKind.PropertyAccessExpression && parent?.kind !== SyntaxKind.QualifiedName) || isMember) && this.isLate(file)) return { at: identifier, name: "the module", from }
        continue
      }
      const target = this.program.unitOf(from, declaration)
      if (target === undefined || target.key === unit.key || isType(declaration) || isType(target.statement)) continue
      // A member of an object that a unit declares is no name of the unit.
      if (isMember && !same(target.node, declaration)) continue
      const isAway = wasAway || file !== this.home
      const isLate = file === this.home ? wasAway && target.node.pos >= this.unit.node.pos : this.isLate(file)
      if (isLate && !(declaration.kind === SyntaxKind.FunctionDeclaration && !this.handedOn.has(target.key) && this.exists(isMember ? innerOf(object) : identifier, unit, file, this.kinds.areEs))) return { at: identifier, name: textOf(nameOf(declaration)) ?? "the default", from }
      // What is no part of the cycle imports nothing of it.
      if (!this.cycle.has(file) || !(isCalled || holdsMethod(target.node)) || this.seen.has(`${isAway}${target.key}`)) continue
      this.seen.add(`${isAway}${target.key}`)
      this.open.push({ unit: target, isAway })
    }
    return undefined
  }

  /** The file on the way to the declaration that may not hand the name on yet: `export { x } from "./c.ts"` gives `x` where it stands, though
   * `c.ts` has run before. ES modules know every name before any code runs, but what a statement copies is there when it has run. */
  private lateHander(identifier: Node, object: Node | undefined, unit: U): string | undefined {
    const { areEs, areCommonJs } = this.kinds
    // A file that is an ES module may not have begun, though its first line is a copy: its imports come first.
    const stop = (path: string, isCopy: boolean): number => (path === this.home ? this.unit.node.pos : !this.isLate(path) ? Infinity : isCopy && !areCommonJs ? -1 : this.stopOf(path))
    return onTheWay(this.program.adapter, this.imports, keyOf(unit.file), identifier, object, (path, { at, copiedBy }) => (!areEs || copiedBy !== undefined) && at >= stop(path, copiedBy !== undefined))
  }

  /** Another file of the cycle that has not ended can stand at its first import that leads into the cycle, and has run nothing below. */
  private stopOf(file: string): number {
    return this.imports.get(file)!.loads.reduce((first, { path, at }) => (this.cycle.has(path) ? Math.min(first, at) : first), Infinity)
  }

  /** CommonJS puts what an import gives into a variable of the file where the import stands. */
  private isBound(symbol: SymbolRef, unit: U): boolean {
    const file = keyOf(unit.file)
    if (file !== this.home && !this.cycle.has(file)) return true
    const until = file === this.home ? this.unit.node.pos : this.stopOf(file)
    return certain(() => this.program.adapter.declarationsOf(symbol)).every((declaration) => {
      if (!IMPORTED.has(declaration.kind)) return true
      let statement = declaration
      while (statement.parent !== undefined && statement.parent.kind !== SyntaxKind.SourceFile) statement = statement.parent
      return statement.pos < until
    })
  }

  /** A function declaration has no value to wait for. But CommonJS hands it on at the start of its own file, so only the file that asks
   * for it directly has it for sure: any other one on the way may not have got to its imports. */
  private exists(name: Node, unit: U, file: string, isEsModule: boolean): boolean {
    const asked = this.imports.get(this.home)!.names.get(textOf(name) ?? "")
    return isEsModule || (unit.key === this.unit.key && asked?.path === file)
  }
}

function innerOf(node: Node): Node {
  let at = node
  while (isWrapper(at)) at = (at as unknown as { readonly expression: Node }).expression
  return at
}
