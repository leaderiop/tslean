import { readFileSync } from "node:fs"

import { pushAll } from "@ts-lean/tsir"
import type { Assumption, SourceSpan } from "@ts-lean/tsir"

import type { DeclarationOutcome } from "./lower/module.ts"
import type { LoadedProject } from "./project.ts"
import { surelyAddsNothing } from "./declaration-text.ts"
import { declarationPackage, isEsLibraryPath } from "./origin.ts"
import { relativeToRoot } from "./span.ts"
import { hasOneIn, holdersIn, isModule, textOf } from "./lower/syntax-shape.ts"
import { CheckerPanicError, SyntaxKind, certain, type CheckerAdapter, type Node, type SourceFile, type SymbolRef } from "./tsapi.ts"

/**
 * Which declaration files does a result believe (T-P6-554)?
 *
 * A value of a package is refused, and so is a function of the library that a package types anew. What stays is a type: a parameter
 * declared with a type of a package has the values that its declaration file says, and no source of the program shows whether the code
 * of the package keeps to it. One entry of the report names those files. The library's own files are not meant: what it does is modelled.
 */

/** The id of the entry, one for a program. Every module carries it: a type is used through any chain of the program's own. */
export const DECLARED_TYPES_ID = "a:declared-types.1"

/** At most this many files of one package are named (the rest are counted). */
const NAMED_FILES = 5

const isDeclarationFile = (path: string): boolean => /\.d\.(?:[^/]+\.)?[cm]?ts$/.test(path)
const isStated = (path: string): boolean => isDeclarationFile(path) && !isEsLibraryPath(path)

/** A top-level statement of the program's own modules. */
interface Statement {
  readonly node: Node
  readonly file: SourceFile
}

/** The kinds of type nodes whose type comes from the names inside them, from the library's own types, and from what they write: nothing else can
 * bring one from a declaration file. A kind that TypeScript adds is not here, and one that is not here makes every loaded file count. */
const TYPES_OF_NAMES: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.TypePredicate, SyntaxKind.TypeReference, SyntaxKind.FunctionType, SyntaxKind.ConstructorType, SyntaxKind.TypeQuery, SyntaxKind.TypeLiteral, SyntaxKind.ArrayType, SyntaxKind.TupleType, SyntaxKind.OptionalType,
  SyntaxKind.RestType, SyntaxKind.UnionType, SyntaxKind.IntersectionType, SyntaxKind.ConditionalType, SyntaxKind.InferType, SyntaxKind.ParenthesizedType, SyntaxKind.ThisType, SyntaxKind.TypeOperator, SyntaxKind.IndexedAccessType,
  SyntaxKind.MappedType, SyntaxKind.LiteralType, SyntaxKind.NamedTupleMember, SyntaxKind.TemplateLiteralType, SyntaxKind.TemplateLiteralTypeSpan, SyntaxKind.ImportType,
])
export const isTypeOfNames = (kind: SyntaxKind): boolean => TYPES_OF_NAMES.has(kind)

/** What a statement names; `undefined`: it has a type that nobody knows how to follow. */
function namesIn({ node: statement }: Statement, isFollowed: (kind: SyntaxKind) => boolean): readonly Node[] | undefined {
  const names: Node[] = []
  let isKnown = true
  const visit = (node: Node): void => {
    if (node.kind >= SyntaxKind.FirstTypeNode && node.kind <= SyntaxKind.LastTypeNode && !isFollowed(node.kind)) isKnown = false
    // `typeof import("pkg")` and `export * from "pkg"` name the file.
    if (node.kind === SyntaxKind.Identifier || (node.kind === SyntaxKind.StringLiteral && (node.parent.kind === SyntaxKind.ExportDeclaration || node.parent.parent?.kind === SyntaxKind.ImportType))) names.push(node)
    node.forEachChild(visit)
  }
  visit(statement)
  return isKnown ? names : undefined
}

/** The statements of `file` that a result can be about, apart from an import and an `export { … }`: none that is refused as a whole. All of a
 * script counts, refused or not, for nothing has to name it (`(typeof globalThis)["x"]`). A `declare global` is never refused. */
function keptIn(path: string, file: SourceFile, outcomes: readonly DeclarationOutcome[]): readonly Statement[] {
  const placesOf = (ofRefused: boolean): SourceSpan[] => outcomes.flatMap(({ status, span }) => (span?.file === path && (status === "refused") === ofRefused ? [span] : []))
  const refused = new Set(placesOf(true).map(({ start, end }) => `${start}:${end}`))
  const hasKept = hasOneIn(placesOf(false))
  const isRefused = (node: Node): boolean => {
    const place = { start: node.getStart(file), end: node.end }
    return refused.has(`${place.start}:${place.end}`) && !hasKept(place)
  }
  const isGlobal = !isModule(file)
  return file.statements.filter((node) => node.kind !== SyntaxKind.ImportDeclaration && node.kind !== SyntaxKind.ExportDeclaration && (isGlobal || !isRefused(node))).map((node) => ({ node, file }))
}

/** Whether a declaration file states something that no name has to lead to: it adds to the global scope or to another module, and with that perhaps
 * to a type of the library, which a result can have without a name for it. */
export const addsElsewhere = (file: SourceFile): boolean => file.statements.length > 0 && (!isModule(file) || file.statements.some(isAddition))
/** {@link addsElsewhere} by the text, where that is enough: the tree of each file comes from the checker, and a program with Effect loads hundreds of them. */
function textAddsNothing(path: string): boolean {
  try {
    return surelyAddsNothing(readFileSync(path, "utf8"))
  } catch {
    return false
  }
}
/** A `declare` of the global scope, or of a module by its text. */
const isAddition = (node: Node): boolean => {
  if (node.kind !== SyntaxKind.ModuleDeclaration) return false
  const { name } = node as unknown as { readonly name: Node }
  return name.kind === SyntaxKind.StringLiteral || textOf(name) === "global"
}

/** What the results of a program rest on, of the declaration files apart from the library's. */
export interface Believed {
  /** The files that state a type which a result can rest on. */
  readonly files: Iterable<string>
  /** Those of them that a result leads to by its names. The others add to the global scope or to a module, used or not. */
  readonly named: Iterable<string>
  /** The modules of the program with a result that leads to one of `paths`. */
  readonly leadingTo: (paths: ReadonlySet<string>) => ReadonlySet<string>
}

/** {@link Believed}; `undefined`: no telling. A result has its types
 * from what its declaration names, from what that names in turn, and so on: a refused declaration on the way counts (`ReturnType<typeof refused>`).
 * A name of a module (`typeof b`, `import("./b.ts")`) is one of all that the module exports. */
function filesRead(files: ReadonlyMap<string, SourceFile>, { adapter, program }: Loaded, outcomes: readonly DeclarationOutcome[], isFollowed: (kind: SyntaxKind) => boolean): Believed | undefined {
  const own = new Map([...files.values()].filter((file) => !file.isDeclarationFile).map((file) => [file.fileName, file]))
  const statementsWith = new Map([...own].map(([name, file]) => [name, holdersIn<Node>([...file.statements], (statement) => statement)] as const))
  const seen = new Set<string>()
  const open: Statement[] = []
  const keyOf = (statement: Statement): string => `${statement.file.fileName}:${statement.node.pos}`
  const reach = (statement: Statement): void => {
    const key = keyOf(statement)
    if (seen.has(key)) return
    seen.add(key)
    open.push(statement)
  }
  const byFile = new Map<string, DeclarationOutcome[]>()
  for (const outcome of outcomes) {
    if (outcome.span === undefined) continue
    const inFile = byFile.get(outcome.span.file)
    if (inFile === undefined) byFile.set(outcome.span.file, [outcome])
    else inFile.push(outcome)
  }
  const keptOf = new Map([...files].filter(([, file]) => own.has(file.fileName)).map(([path, file]) => [path, keptIn(path, file, byFile.get(path) ?? [])]))
  for (const kept of keptOf.values()) for (const statement of kept) reach(statement)
  if (open.length === 0) return { files: [], named: [], leadingTo: () => new Set() }
  const named = new Set<string>()
  /** By symbol: the files and the statements that declare it. By statement: the symbols that it names. */
  const declared = new Map<SymbolRef, { readonly paths: readonly string[]; readonly statements: string[] }>()
  const names = new Map<string, readonly (SymbolRef | undefined)[]>()
  const read = new Set(statedFiles(program).filter((path) => !textAddsNothing(path) && addsElsewhere(program.getSourceFile(path)!)))
  // All open statements ask together: one question for each of them is a round trip for each statement of the program.
  for (let round = open.splice(0); round.length > 0; round = open.splice(0)) {
    const asked: Node[] = []
    const ends: number[] = []
    for (const statement of round) {
      const inside = namesIn(statement, isFollowed)
      if (inside === undefined) return undefined
      pushAll(asked, inside)
      ends.push(asked.length)
    }
    const symbols = certain(() => adapter.symbolsAt(asked))
    round.forEach((statement, i) => names.set(keyOf(statement), symbols.slice(ends[i - 1] ?? 0, ends[i])))
    for (const symbol of new Set(symbols)) {
      if (symbol === undefined) continue
      const canonical = certain(() => adapter.canonicalSymbol(symbol))
      const paths = adapter.declarationPaths(canonical)
      const statements: string[] = []
      declared.set(symbol, { paths, statements })
      for (const path of paths) if (isStated(path)) named.add(path)
      if (!paths.some((path) => own.has(path))) continue
      const lead = (statement: Statement): void => {
        statements.push(keyOf(statement))
        reach(statement)
      }
      for (const declaration of certain(() => adapter.declarationsOf(canonical, (path) => own.has(path)))) {
        const file = own.get((declaration.getSourceFile() as SourceFile).fileName)!
        if (declaration.kind !== SyntaxKind.SourceFile) for (const node of statementsWith.get(file.fileName)!(declaration)) lead({ node, file })
        else for (const node of file.statements) lead({ node, file })
      }
    }
  }
  const leadingTo = (paths: ReadonlySet<string>): ReadonlySet<string> => {
    // From the symbols that are declared there, back through each statement that names one and each symbol that this statement declares.
    const naming = groupedBy([...names].flatMap(([statement, symbols]) => [...new Set(symbols)].flatMap((symbol) => (symbol === undefined ? [] : [[symbol, statement] as const]))))
    const declaring = groupedBy([...declared].flatMap(([symbol, { statements }]) => statements.map((statement) => [statement, symbol] as const)))
    const from = new Set([...declared].flatMap(([symbol, each]) => (each.paths.some((path) => paths.has(path)) ? [symbol] : [])))
    const leads = new Set<string>()
    for (const symbol of from) for (const statement of naming.get(symbol) ?? []) {
      if (leads.has(statement)) continue
      leads.add(statement)
      for (const next of declaring.get(statement) ?? []) from.add(next)
    }
    return new Set([...keptOf].flatMap(([path, kept]) => (kept.some((statement) => leads.has(keyOf(statement))) ? [path] : [])))
  }
  return { files: new Set([...read, ...named]), named, leadingTo }
}
function groupedBy<K, V>(pairs: readonly (readonly [K, V])[]): ReadonlyMap<K, readonly V[]> {
  const groups = new Map<K, V[]>()
  for (const [key, value] of pairs) {
    const group = groups.get(key)
    if (group === undefined) groups.set(key, [value])
    else group.push(value)
  }
  return groups
}
const statedFiles = (program: LoadedProject["program"]): readonly string[] => program.getSourceFileNames().filter(isStated)
type Loaded = Pick<LoadedProject, "adapter" | "program">

/** The declaration files that the program names a type of, by who states them. */
export interface DeclaredTypes {
  /** The installed package, by the name and the version of its `package.json`; `null`: a file of the program itself. */
  readonly package: string | null
  /** From the folder of the package, or from the root of the repository. All of them, in code-unit order. */
  readonly files: readonly string[]
}

/** The files that `filesRead` finds, or every one that the program has loaded, where it cannot tell or the checker fails at one of its
 * questions: the entry must not lack one. */
export function filesBelieved(files: ReadonlyMap<string, SourceFile>, project: Loaded, outcomes: readonly DeclarationOutcome[], isFollowed: (kind: SyntaxKind) => boolean = isTypeOfNames): Believed {
  const every = (): Believed => {
    const stated = statedFiles(project.program)
    return { files: stated, named: stated, leadingTo: (paths) => new Set(stated.some((path) => paths.has(path)) ? files.keys() : []) }
  }
  try {
    return filesRead(files, project, outcomes, isFollowed) ?? every()
  } catch (error) {
    if (!(error instanceof CheckerPanicError)) throw error
    return every()
  }
}

/** The declaration files that the results of the program believe, the program's own first, then by package. */
export const declaredTypesOf = (files: ReadonlyMap<string, SourceFile>, project: Loaded, outcomes: readonly DeclarationOutcome[], repoRoot: string, isFollowed = isTypeOfNames): readonly DeclaredTypes[] =>
  declaredTypesIn(project.adapter, filesBelieved(files, project, outcomes, isFollowed).files, repoRoot)

/** The same, of the files that {@link filesBelieved} gave. */
export function declaredTypesIn(adapter: CheckerAdapter, believed: Iterable<string>, repoRoot: string): readonly DeclaredTypes[] {
  const byOwner = new Map<string | null, Set<string>>()
  for (const path of believed) {
    const installed = declarationPackage(adapter, path)
    const { name, version } = installed?.manifest ?? { name: installed?.installedAs ?? null, version: undefined }
    const owner = version === undefined ? name : `${name}@${version}`
    const file = installed === undefined ? (relativeToRoot(path, repoRoot) ?? path.slice(path.lastIndexOf("/") + 1)) : path.replaceAll("\\", "/").slice(installed.directory.length + 1)
    byOwner.set(owner, (byOwner.get(owner) ?? new Set()).add(file))
  }
  return [...byOwner].map(([owner, read]) => ({ package: owner, files: [...read].sort() })).sort((a, b) => ((a.package ?? "") < (b.package ?? "") ? -1 : 1))
}

/** The entry of the report on them; `undefined` when there is none. */
export function declaredTypesAssumption(declared: readonly DeclaredTypes[], span: SourceSpan): Assumption | undefined {
  if (declared.length === 0) return undefined
  const lines = declared.map(({ package: owner, files }) => {
    const more = files.length > NAMED_FILES ? ` and ${files.length - NAMED_FILES} more` : ""
    return `${owner ?? "the program itself"} (${files.slice(0, NAMED_FILES).join(", ")}${more})`
  })
  const note = `a value of a type that a declaration file states is one of those it states (EL-COMP-007 §9, ASSUMED): no source shows that the code beside the file keeps to it. The program uses types of ${lines.join("; ")}, and with them the types that these name in turn. Of a package that is installed twice with one version, the checker reads one copy for both`
  return { id: DECLARED_TYPES_ID as Assumption["id"], k: "external", span, note }
}
