import { dirname, join } from "node:path"

import { declarationPackage, isEsLibraryPath } from "../origin.ts"
import { CheckerPanicError, SyntaxKind, certain, withApi } from "../tsapi.ts"
import type { CheckerAdapter, Node, OpenedProject, Program, SourceFile, SymbolRef } from "../tsapi.ts"

/* The packages that a project uses, without the project (T-P6-779, T-P6-537).
 *
 * Settings of the project say to which file an import leads, in a package too: `paths`, `rootDirs`, `customConditions`, and what TypeScript adds later.
 * No list of them is kept here. The checker opens the packages a second time, with nothing of the project but its imports of packages, where they
 * stand. Each file of a package must be in both programs, and each import must lead to the same files in both. What the packages say is then read in
 * the second one. The project declares nothing there, so it cannot say what a name means that a package writes (`declare global`, `declare module`). */

/** `ModuleKind` by its numbers, from which the module resolution follows: a tsconfig has the names, and a number in it is dropped without a word. */
const MODULE: Readonly<Record<number, string>> = { 1: "CommonJS", 5: "ES2015", 6: "ES2020", 7: "ES2022", 99: "ESNext", 100: "Node16", 101: "Node18", 102: "Node20", 199: "NodeNext", 200: "Preserve" }

interface Options {
  readonly module?: number
  readonly allowJs?: boolean
  readonly types?: readonly string[]
  readonly jsx?: number
  readonly jsxImportSource?: string
  readonly configFilePath?: string
}

/** The files that declare one module, as a text to compare. Where the file system does not tell the cases apart, a declaration has its path in lower case. */
const asText = (paths: readonly string[]): string => [...new Set(paths)].sort().join("\n").toLowerCase()

/** For each import of `file` the files that it leads to; none, where it leads nowhere. */
const leadsOf = (adapter: CheckerAdapter, { imports }: SourceFile): readonly string[] =>
  certain(() => adapter.symbolsAt(imports)).map((symbol) => (symbol === undefined ? "" : asText(adapter.declarationPaths(symbol))))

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
  for (const file of files) {
    const leads = leadsOf(adapter, file)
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
    // Of the settings only what says how a package is read at all, and not which file an import means.
    compilerOptions: {
      module: MODULE[options.module ?? -1], allowJs: options.allowJs,
      target: "ESNext", strict: true, noEmit: true, skipLibCheck: true, types: (options.types ?? []).filter(isPackageName),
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
  return expected.every(isSame) && paths.every((path) => {
    const file = program.getSourceFile(path)
    if (file === undefined) return false
    const leads = leadsOf(adapter, file)
    return leads.every((to) => to === "" || to.split("\n").every(isInstalled)) && isSame({ path, positions: file.imports.map((name) => name.getStart(file)), leads })
  }) ? modules : undefined
}

/** What stands in the second program where `symbol` is declared: at its name, or, of a whole module, at an import of it. */
function inSecond(adapter: CheckerAdapter, second: OpenedProject, modules: ReadonlyMap<string, Place>, symbol: SymbolRef): SymbolRef | undefined {
  const paths = asText(adapter.declarationPaths(symbol))
  const declaration = certain(() => adapter.primaryDeclaration(symbol))
  const { name } = (declaration ?? {}) as { readonly name?: Node }
  const file = name === undefined ? undefined : certain(() => adapter.sourceFileOf(name))
  const place = declaration?.kind === SyntaxKind.SourceFile ? modules.get(paths) : file === undefined ? undefined : { path: file.fileName, position: name!.getStart(file) }
  const found = place === undefined ? undefined : certain(() => second.symbolsAtPlaces(place.path, [place.position])?.[0])
  return found !== undefined && asText(second.adapter.declarationPaths(found)) === paths ? found : undefined
}

/** The module that a file with JSX imports without a word, by the setting `jsx`: `react-jsx` and `react-jsxdev`. */
const JSX_FILES: ReadonlyMap<number, string> = new Map([[4, "jsx-runtime"], [5, "jsx-dev-runtime"]])
