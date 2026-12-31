import { dirname, join } from "node:path"

import { declarationPackage, isEsLibraryPath } from "../origin.ts"
import { certain, withApi } from "../tsapi.ts"
import type { CheckerAdapter, Node, Program, SourceFile } from "../tsapi.ts"

/* Whether the packages that a project uses mean without it what they mean in it (T-P6-779).
 *
 * Settings of the project say to which file an import leads, in a package too: `paths`, `rootDirs`, `customConditions`, and what TypeScript adds later.
 * No list of them is kept here. The checker opens the packages a second time, with nothing of the project but its imports of packages, where they
 * stand. Each file of a package must be in both programs, and each import must lead to the same files in both. */

/** `ModuleKind` and `ModuleResolutionKind` by their numbers: a tsconfig has the names, and a number in it is dropped without a word. */
const MODULE: Readonly<Record<number, string>> = { 1: "CommonJS", 5: "ES2015", 6: "ES2020", 7: "ES2022", 99: "ESNext", 100: "Node16", 101: "Node18", 102: "Node20", 199: "NodeNext", 200: "Preserve" }
const RESOLUTION: Readonly<Record<number, string>> = { 3: "Node16", 99: "NodeNext", 100: "Bundler" }

interface Options {
  readonly module?: number
  readonly moduleResolution?: number
  readonly allowJs?: boolean
  readonly resolveJsonModule?: boolean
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

/** `files` are those of the project. */
export function packagesStandAlone(files: readonly SourceFile[], program: Program, adapter: CheckerAdapter, repoRoot: string): boolean {
  let answer = ANSWERS.get(program)
  if (answer === undefined) ANSWERS.set(program, (answer = compared(files, program, adapter, repoRoot)))
  return answer
}
/** Several analyses of one program ask. */
const ANSWERS = new WeakMap<Program, boolean>()

function compared(files: readonly SourceFile[], program: Program, adapter: CheckerAdapter, repoRoot: string): boolean {
  const own = new Set(files.map(({ fileName }) => fileName.toLowerCase()))
  const isInstalled = (path: string): boolean => !own.has(path.toLowerCase()) && declarationPackage(adapter, path) !== undefined
  const installed = (of: Program): readonly string[] => of.getSourceFileNames().filter((path) => !isEsLibraryPath(path) && isInstalled(path)).sort()
  const options = program.getCompilerOptions() as Options

  const alone = new Map<string, string>()
  const expected = new Map<string, { readonly positions: readonly number[]; readonly leads: readonly string[] }>()
  for (const file of files) {
    const leads = leadsOf(adapter, file)
    const imports = file.imports.map((name, index) => ({ text: textOf(name), leadsTo: leads[index]! })).filter(({ leadsTo }) => leadsTo.split("\n").some(isInstalled))
    // `#name` stands in the manifest of the project, which says what types it has.
    if (imports.some(({ text }) => text.startsWith("#"))) return false
    const references = file.typeReferenceDirectives.map(({ fileName }) => fileName).filter(isPackageName)
    const jsx = /\.[jt]sx$/.test(file.fileName) ? JSX_FILES.get(options.jsx ?? 0) : undefined
    if (imports.length + references.length === 0 && jsx === undefined) continue
    const before = references.map((name) => `/// <reference types=${JSON.stringify(name)} />\n`).join("")
    const lines = imports.map(({ text }, index) => `import * as _${index} from ${JSON.stringify(text)}\n`)
    const positions = lines.map((line, index) => before.length + lines.slice(0, index).join("").length + line.indexOf('"'))
    alone.set(file.fileName, `${before}${lines.join("")}${jsx === undefined ? "" : `import ${JSON.stringify(`${options.jsxImportSource ?? "react"}/${jsx}`)}\n`}export {}\n`)
    expected.set(file.fileName, { positions, leads: imports.map(({ leadsTo }) => leadsTo) })
  }

  const config = join(options.configFilePath === undefined ? repoRoot : dirname(options.configFilePath), "tsconfig.ts-lean-packages-alone.json")
  alone.set(config, JSON.stringify({
    // Of the settings only what says how a package is read at all, and not which file an import means.
    compilerOptions: {
      module: MODULE[options.module ?? -1], moduleResolution: RESOLUTION[options.moduleResolution ?? -1], allowJs: options.allowJs, resolveJsonModule: options.resolveJsonModule,
      target: "ESNext", strict: true, noEmit: true, skipLibCheck: true, types: (options.types ?? []).filter(isPackageName),
    },
    files: [...expected.keys()],
  }))
  return withApi(repoRoot, (session) => {
    const second = session.openProject(config)
    if (second === undefined) return false
    const paths = installed(program)
    if (paths.join("\n") !== installed(second.program).join("\n")) return false
    const same = (path: string, positions: readonly number[], before: readonly string[]): boolean => {
      const after = second.declaringFilesAt(path, positions)
      return after?.length === before.length && after.every((paths, index) => asText(paths) === before[index])
    }
    return [...expected].every(([path, { positions, leads }]) => same(path, positions, leads)) && paths.every((path) => {
      const file = program.getSourceFile(path)
      if (file === undefined) return false
      const leads = leadsOf(adapter, file)
      return leads.every((to) => to === "" || to.split("\n").every(isInstalled)) && same(path, file.imports.map((name) => name.getStart(file)), leads)
    })
  }, alone)
}

/** The module that a file with JSX imports without a word, by the setting `jsx`: `react-jsx` and `react-jsxdev`. */
const JSX_FILES: ReadonlyMap<number, string> = new Map([[4, "jsx-runtime"], [5, "jsx-dev-runtime"]])
