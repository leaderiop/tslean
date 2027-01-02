import { dirname, join } from "node:path"

import { declarationPackage, isEsLibraryPath } from "../origin.ts"
import { CheckerPanicError, SyntaxKind, certain, withApi } from "../tsapi.ts"
import type { CheckerAdapter, Node, OpenedProject, Program, SignatureRef, SourceFile, SymbolRef, TypeFact, TypeRef } from "../tsapi.ts"

/* The packages that a project uses, without the project (T-P6-779, T-P6-537).
 *
 * Settings of the project say to which file an import leads, in a package too: `paths`, `rootDirs`, `customConditions`, and what TypeScript adds later.
 * No list of them is kept here. The checker opens the packages a second time, with nothing of the project but its imports of packages, where they
 * stand. Each file of a package must be in both programs, and each import must lead to the same files in both. What the packages say is then read in
 * the second one. The project declares nothing there, so it cannot say what a name means that a package writes (`declare global`, `declare module`). */

/** `ModuleKind` by its numbers, from which the module resolution follows: a tsconfig has the names, and a number in it is dropped without a word. */
const MODULE: Readonly<Record<number, string>> = { 1: "CommonJS", 5: "ES2015", 6: "ES2020", 7: "ES2022", 99: "ESNext", 100: "Node16", 101: "Node18", 102: "Node20", 199: "NodeNext", 200: "Preserve" }

/** `ScriptTarget`: 9 is ES2022. */
const targetOf = (target: number | undefined): string | undefined => (target === undefined ? undefined : target === 99 ? "ESNext" : `ES${2013 + target}`)

interface Options {
  readonly target?: number
  readonly lib?: readonly string[]
  readonly exactOptionalPropertyTypes?: boolean
  readonly noUncheckedIndexedAccess?: boolean
  readonly module?: number
  readonly allowJs?: boolean
  readonly types?: readonly string[]
  readonly jsx?: number
  readonly jsxImportSource?: string
  readonly configFilePath?: string
}

/** The files that declare one module, as a text to compare. Where the file system does not tell the cases apart, a declaration has its path in lower case. */
const asText = (paths: readonly string[]): string => [...new Set(paths)].sort().join("\n").toLowerCase()

/** For each import of each file the files that it leads to; none, where it leads nowhere. All are one question: packages load hundreds of files. */
function leadsOf(adapter: CheckerAdapter, files: readonly SourceFile[]): readonly (readonly string[])[] {
  const leads = certain(() => adapter.symbolsAt(files.flatMap(({ imports }) => [...imports]))).map((symbol) => (symbol === undefined ? "" : asText(adapter.declarationPaths(symbol))))
  let next = 0
  return files.map(({ imports }) => leads.slice(next, (next += imports.length)))
}

const textOf = (name: Node): string => (name as unknown as { readonly text: string }).text
/** Neither a path nor a name from the manifest of the project: it can only be found among the packages. */
const isPackageName = (text: string): boolean => /^[^./#\\]/.test(text)

/** The packages in the second program. */
export interface PackagesAlone {
  readonly adapter: CheckerAdapter
  /** What a package declares there as `symbol`, a symbol of the project's program. */
  readonly symbolOf: (symbol: SymbolRef) => SymbolRef | undefined
}
interface Place { readonly path: string; readonly position: number }

/** The project that is compared: its files, without those of packages. */
interface Compared { readonly files: readonly SourceFile[]; readonly program: Program; readonly adapter: CheckerAdapter; readonly isInstalled: (path: string) => boolean }
/** Where the imports of a file stand, and the files that each leads to. */
interface Leads { readonly path: string; readonly positions: readonly number[]; readonly leads: readonly string[] }

/** Where the checker has no answer, nothing is known of the packages. That ends no more than this question (T-CHK-13). */
function unlessLost<A>(ask: () => A): A | undefined {
  try {
    return ask()
  } catch (error) {
    if (!(error instanceof CheckerPanicError)) throw error
    return undefined
  }
}

/** Gives `use` the packages without the project, `files`; `undefined`, where they are not the same there. They are open as long as `use` runs. */
export function withPackagesAlone<A>(files: readonly SourceFile[], program: Program, adapter: CheckerAdapter, repoRoot: string, use: (alone: PackagesAlone | undefined) => A): A {
  const own = new Set(files.map(({ fileName }) => fileName.toLowerCase()))
  const isInstalled = (path: string): boolean => !own.has(path.toLowerCase()) && declarationPackage(adapter, path) !== undefined
  const project: Compared = { files, program, adapter, isInstalled }
  const short = unlessLost(() => shortForm(project, repoRoot))
  if (short === undefined) return use(undefined)
  return withApi(repoRoot, (session) => {
    const second = session.openProject(short.config)
    const modules = second === undefined ? undefined : unlessLost(() => modulesOfBoth(project, short.expected, second))
    return use(second === undefined || modules === undefined ? undefined : { adapter: second.adapter, symbolOf: (symbol) => inSecond(adapter, second, modules, symbol) })
  }, short.texts)
}

/** The files of the second program that are not installed: what the project imports of packages, and a tsconfig. */
function shortForm({ files, program, adapter, isInstalled }: Compared, repoRoot: string): { readonly config: string; readonly texts: ReadonlyMap<string, string>; readonly expected: readonly Leads[] } | undefined {
  const options = program.getCompilerOptions() as Options
  const texts = new Map<string, string>()
  const expected: Leads[] = []
  const leadsOfAll = leadsOf(adapter, files)
  for (const [number, file] of files.entries()) {
    const leads = leadsOfAll[number]!
    // One that leads nowhere has to lead nowhere there too: the checker says the same where it gives no answer.
    const imports = file.imports.map((name, index) => ({ text: textOf(name), leadsTo: leads[index]! })).filter(({ leadsTo }) => leadsTo === "" || leadsTo.split("\n").some(isInstalled))
    // `#name` stands in the manifest of the project, which says what types it has.
    if (imports.some(({ text }) => text.startsWith("#"))) return undefined
    const references = file.typeReferenceDirectives.map(({ fileName }) => fileName).filter(isPackageName)
    const jsx = /\.[jt]sx$/.test(file.fileName) ? JSX_FILES.get(options.jsx ?? 0) : undefined
    if (imports.length + references.length === 0 && jsx === undefined) continue
    const before = references.map((name) => `/// <reference types=${JSON.stringify(name)} />\n`).join("")
    const lines = imports.map(({ text }, index) => `import * as _${index} from ${JSON.stringify(text)}\n`)
    const positions = lines.map((line, index) => before.length + lines.slice(0, index).join("").length + line.indexOf('"'))
    texts.set(file.fileName, `${before}${lines.join("")}${jsx === undefined ? "" : `import ${JSON.stringify(`${options.jsxImportSource ?? "react"}/${jsx}`)}\n`}export {}\n`)
    expected.push({ path: file.fileName, positions, leads: imports.map(({ leadsTo }) => leadsTo) })
  }

  const config = join(options.configFilePath === undefined ? repoRoot : dirname(options.configFilePath), "tsconfig.ts-lean-packages-alone.json")
  texts.set(config, JSON.stringify({
    // Of the settings only what says how a package is read at all, what the library declares, and what an optional member and `typeof table.key` can be. None says which file an
    // import means, or what a name means that the project declares.
    compilerOptions: {
      module: MODULE[options.module ?? -1], allowJs: options.allowJs,
      target: targetOf(options.target), lib: options.lib?.map((file) => file.replace(/^lib\.|\.d\.ts$/g, "")), exactOptionalPropertyTypes: options.exactOptionalPropertyTypes,
      noUncheckedIndexedAccess: options.noUncheckedIndexedAccess,
      strict: true, noEmit: true, skipLibCheck: true, types: (options.types ?? []).filter(isPackageName),
    },
    files: expected.map(({ path }) => path),
  }))
  return { config, texts, expected }
}

/** Where an import of each module stands, by the files that declare it; `undefined`, where the two programs do not have the same packages. */
function modulesOfBoth({ program, adapter, isInstalled }: Compared, expected: readonly Leads[], second: OpenedProject): ReadonlyMap<string, Place> | undefined {
  const installed = (of: Program): readonly string[] => of.getSourceFileNames().filter((path) => !isEsLibraryPath(path) && isInstalled(path)).sort()
  const paths = installed(program)
  if (paths.join("\n") !== installed(second.program).join("\n")) return undefined
  const modules = new Map<string, Place>()
  const isSame = ({ path, positions, leads }: Leads): boolean =>
    second.symbolsAtPlaces(path, positions)?.every((symbol, index) => {
      modules.set(leads[index]!, { path, position: positions[index]! })
      return (symbol === undefined ? "" : asText(second.adapter.declarationPaths(symbol))) === leads[index]
    }) === true
  if (!expected.every(isSame)) return undefined
  const files = paths.map((path) => program.getSourceFile(path))
  if (!files.every((file) => file !== undefined)) return undefined
  const here = leadsOf(adapter, files)
  if (!here.every((leads) => leads.every((to) => to === "" || to.split("\n").every(isInstalled)))) return undefined
  // An installed file is the same one in both programs, so the nodes of the one tree name the places of the other.
  const there = leadsOf(second.adapter, files)
  files.forEach((file, number) => file.imports.forEach((name, index) => modules.set(here[number]![index]!, { path: paths[number]!, position: name.getStart(file) })))
  return here.every((leads, number) => leads.every((to, index) => to === there[number]![index])) ? modules : undefined
}

/** What stands in the second program where `symbol` is declared: at its name or at the word `default`, or, of a whole module, at an import of it. */
function inSecond(adapter: CheckerAdapter, second: OpenedProject, modules: ReadonlyMap<string, Place>, symbol: SymbolRef): SymbolRef | undefined {
  const paths = asText(adapter.declarationPaths(symbol))
  const declaration = certain(() => adapter.primaryDeclaration(symbol))
  const view = (declaration ?? {}) as { readonly name?: Node; readonly modifiers?: readonly Node[] }
  // `export default function (): A`: the checker has the function at that word.
  const name = view.name ?? view.modifiers?.find(({ kind }) => kind === SyntaxKind.DefaultKeyword)
  const file = name === undefined ? undefined : certain(() => adapter.sourceFileOf(name))
  const place = declaration?.kind === SyntaxKind.SourceFile ? modules.get(paths) : file === undefined ? undefined : { path: file.fileName, position: name!.getStart(file) }
  const found = place === undefined ? undefined : certain(() => second.symbolsAtPlaces(place.path, [place.position])?.[0])
  return found !== undefined && asText(second.adapter.declarationPaths(found)) === paths ? found : undefined
}

/** The module that a file with JSX imports without a word, by the setting `jsx`: `react-jsx` and `react-jsxdev`. */
const JSX_FILES: ReadonlyMap<number, string> = new Map([[4, "jsx-runtime"], [5, "jsx-dev-runtime"]])

/** A larger or deeper type is not compared: one can make a new type at each step (`type T<A> = { next: T<[A]> }`). */
const MOST_PARTS = 5_000
const DEEPEST = 100
/** Forms that the checker leaves as they are written, until it knows a type parameter: it does not say what they are made of. A mapped type is one, too,
 * and nothing tells one that waits. */
const WAITS: readonly TypeFact[] = ["conditional", "indexedAccess", "substitution", "templateLiteral", "stringMapping", "mapped"]
/** It is what its text says. */
const HAS_A_WORD: readonly TypeFact[] = ["any", "error", "unknown", "never", "void", "undefined", "null", "number", "string", "boolean", "bigint", "esSymbol"]

/** The type of `member` as a text that is the same in two programs only where the type is: by its declarations, and never by a name alone, which can mean
 * another type in each. `undefined`: it has a part that cannot be compared. */
export function typeInWords(adapter: CheckerAdapter, member: SymbolRef): string | undefined {
  const text = inWords(adapter, certain(() => adapter.typeOfSymbol(member)))
  return text === undefined ? undefined : `${[...adapter.declarationPlaces(member)].sort().join(",")} ${text}`
}

/** `isFree`: a type parameter in it makes it one that cannot be compared. */
function inWords(adapter: CheckerAdapter, whole: TypeRef | undefined, isFree = false): string | undefined {
  const seen = new Map<number, number>()
  let isKnown = true
  const placesOf = (symbol: SymbolRef | undefined): string => (symbol === undefined ? "" : [...adapter.declarationPlaces(symbol)].sort().join(","))
  const all = (types: readonly (TypeRef | undefined)[]): string => `<${types.map(write).join(";")}>`
  const typeOf = (symbol: SymbolRef): string => write(certain(() => adapter.typeOfSymbol(symbol)))
  const signature = (of: SignatureRef): string => {
    const { typeParameters, thisParameter, parameters, rest, returnType } = certain(() => ({ ...adapter.signatureShape(of) })) // Each part is asked for when it is read.
    const says = certain(() => adapter.predicateOf(of))
    const taken = parameters.map((parameter) => `${placesOf(parameter)}:${typeOf(parameter)}`).join(";")
    const claim = says === undefined ? "" : ` says ${says.isAssertion} ${says.name} ${says.type === undefined ? "" : write(says.type)}`
    return `${all(typeParameters)}(${thisParameter === undefined ? "" : `this:${typeOf(thisParameter)};`}${rest ? "..." : ""}${taken})=>${write(returnType)}${claim}`
  }
  const inPlace = (type: TypeRef): string => {
    const members = certain(() => adapter.properties(type)).map((symbol) => `${JSON.stringify(adapter.symbolName(symbol))}${adapter.symbolFacts(symbol).has("optional") ? "?" : ""}@${placesOf(symbol)}:${typeOf(symbol)}`)
    const calls = certain(() => adapter.callSignatures(type)).map(signature)
    const makes = certain(() => adapter.constructSignatures(type)).map((each) => `new ${signature(each)}`)
    const indexes = certain(() => adapter.indexInfos(type)).map(({ keyType, value }) => `[${write(keyType)}]:${write(value)}`)
    return `{${[...members, ...calls, ...makes, ...indexes].join("|")}}`
  }
  /** `= A` of `<B = A>`. The checker has it only as it is written, and not for the type arguments of the object. */
  const withoutArgument = (parameter: SymbolRef | undefined): string => {
    // A default can name its own type (`type F = <B = F>(x: B) => void`), so none is read in another.
    if (isFree) isKnown = false
    if (isFree) return ""
    const declaration = parameter === undefined ? undefined : certain(() => adapter.primaryDeclaration(parameter))
    const written = declaration?.kind === SyntaxKind.TypeParameter ? adapter.typeParameterDefault(declaration) : undefined
    const text = written === undefined ? "" : inWords(adapter, certain(() => adapter.typeAt(written)), true)
    if (text === undefined) isKnown = false
    return text === undefined || text === "" ? "" : `=${text}`
  }
  let depth = 0
  const write = (type: TypeRef | undefined): string => {
    depth++
    try {
      return writeAt(type)
    } finally {
      depth--
    }
  }
  const writeAt = (type: TypeRef | undefined): string => {
    if (type === undefined || seen.size > MOST_PARTS || depth > DEEPEST) isKnown = false
    if (type === undefined || !isKnown) return ""
    const facts = adapter.typeFacts(type)
    if (WAITS.some((fact) => facts.has(fact))) isKnown = false
    if (HAS_A_WORD.some((fact) => facts.has(fact)) && !facts.has("enum")) return HAS_A_WORD.filter((fact) => facts.has(fact)).join(" ")
    const before = seen.get(adapter.typeId(type))
    if (before !== undefined) return `#${before}`
    seen.set(adapter.typeId(type), seen.size)
    const symbol = certain(() => adapter.typeSymbol(type))
    const at = `@${placesOf(symbol)}`
    if (facts.has("union")) return `|${all(certain(() => adapter.unionParts(type)))}`
    if (facts.has("intersection")) return `&${all(certain(() => adapter.intersectionParts(type)))}`
    if (facts.has("enum") && symbol !== undefined) return `enum${at}`
    if (facts.has("literal")) return JSON.stringify(certain(() => adapter.stringLiteralText(type))) ?? certain(() => adapter.typeText(type))
    if (facts.has("typeParameter")) return `parameter${at}${withoutArgument(symbol)}${certain(() => adapter.declaresConstraint(type)) === true ? all([certain(() => adapter.baseConstraint(type))]) : ""}`
    const parts = certain(() => (facts.has("tuple") ? adapter.tupleElements(type) : undefined))
    if (parts !== undefined) return `tuple ${certain(() => adapter.typeText(type)).startsWith("readonly ")} ${parts.map(({ kind, type: part }) => `${kind} ${write(part)}`).join(";")}`
    if (facts.has("reference")) return `${at}${all(certain(() => adapter.typeArguments(type)) ?? [undefined])}`
    if (!facts.has("object")) {
      if (facts.has("esSymbolLike") && symbol !== undefined) return `symbol${at}`
      if (certain(() => adapter.typeText(type)) === "object") return "object"
      isKnown = false // `keyof T`
      return ""
    }
    const isNamed = symbol !== undefined && (["interface", "class"] as const).some((fact) => adapter.symbolFacts(symbol).has(fact))
    // `typeof C` has the declarations of `C`: a class, or an interface with a function or a namespace of its name.
    // Only the type that the declarations name is what they say: another can be made of an argument that they do not have.
    const declared = isNamed ? certain(() => adapter.declaredTypeOfSymbol(symbol)) : undefined
    return declared !== undefined && adapter.typeId(declared) === adapter.typeId(type) ? at : `in place${at}${inPlace(type)}`
  }
  const text = write(whole)
  return isKnown ? text : undefined
}
