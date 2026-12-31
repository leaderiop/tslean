/**
 * The program that the user runs, where TypeScript writes CommonJS for it (T-P6-627, EL-COMP-009 §8.6): Node's type stripping makes an ES module
 * of each file, so a project with files that TypeScript does not take for ES modules is run from the output of its own compiler, with its options.
 */
import { execFile } from "node:child_process"
import { copyFileSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import type { SourcesRan } from "@ts-lean/drt"

export interface EmittedForm {
  /** The file that Node runs for a source file: the emitted one, or the source where there is none. */
  readonly fileOf: (source: string) => string
  /** The sources run and not the output: why, and the files that TypeScript compiles to another form than Node gives them. */
  readonly sourcesRan?: SourcesRan
}

export interface EmittedFormOptions {
  readonly tsconfig: string
  /** The folder that the module paths of the program are relative to. */
  readonly sources: string
  /** The files that TypeScript does not take for ES modules, relative to `sources` (`notEs` of the extraction). */
  readonly notEs: readonly string[]
  /** An empty folder of the caller's. */
  readonly work: string
  /** Where the compiler of ts-lean lies, for a project that has none. */
  readonly repository: string
  readonly signal?: AbortSignal
}

/** The sources as they are: what a project of ES modules runs. */
export const SOURCE_FORM: EmittedForm = { fileOf: (source) => source }

/** What the screen says of it. */
export const sourcesRanLine = ({ why }: SourcesRan): string => `${why}; Node runs its sources as ES modules`

const existsSync = (path: string): boolean => {
  try {
    return realpathSync(path) !== ""
  } catch {
    return false
  }
}
const above = (folder: string): readonly string[] => (dirname(folder) === folder ? [folder] : [folder, ...above(dirname(folder))])
const nearest = (folder: string, name: string): string | undefined => above(folder).map((each) => join(each, name)).find((path) => existsSync(path))
const JS: Readonly<Record<string, string>> = { ts: "js", tsx: "js", mts: "mjs", cts: "cjs", js: "js", jsx: "js", mjs: "mjs", cjs: "cjs" }
const emittedName = (path: string): string => path.replace(/\.([cm]?[jt]s|[jt]sx)$/, (_, ending: string) => `.${JS[ending]!}`)

const isDeclaration = (path: string): boolean => /\.d\.(?:[^/]+\.)?[cm]?ts$/.test(path)
const isCode = (path: string): boolean => /\.(?:[cm]?[jt]s|[jt]sx)$/.test(path) && !isDeclaration(path)
/** The folders and files below `sources` at `at`, without the packages and what a dot hides. */
const entriesOf = (sources: string, at: string) => readdirSync(join(sources, at), { withFileTypes: true }).filter((entry) => entry.name !== "node_modules" && !entry.name.startsWith("."))

interface Said { readonly ok: boolean; readonly text: string }
const run = (file: string, args: readonly string[], cwd: string, signal: AbortSignal | undefined): Promise<Said> =>
  new Promise((done) => {
    execFile(file, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...(signal === undefined ? {} : { signal }) }, (error, stdout, stderr) => { done({ ok: error === null, text: `${stdout}${stderr}`.trim() || (error?.message ?? "") }) })
  })

type Manifest = Readonly<Record<string, unknown>> & { readonly type?: unknown }
/** The `imports` and `exports` of a package name files; one that is compiled is named by its output. */
const namesOutput = (target: unknown): unknown =>
  typeof target === "string" ? (target.startsWith("./") && !isDeclaration(target) ? emittedName(target) : target)
  : Array.isArray(target) ? target.map(namesOutput)
  : typeof target === "object" && target !== null ? Object.fromEntries(Object.entries(target).map(([key, own]) => [key, namesOutput(own)]))
  : target

/** The output finds what is not compiled where the sources do: each folder's `package.json` and `node_modules`, the nearest ones above, and the files beside
 * the sources. A script is copied, so that what it loads is of the output; where that would give it another module form, and for any other file, it is a link. */
function layBeside(sources: string, out: string, allCommonJs: boolean): void {
  const manifestOf = (folder: string): Manifest | undefined => (existsSync(join(folder, "package.json")) ? JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as Manifest : undefined)
  const lay = (from: string, to: string): void => {
    const manifest = manifestOf(from)
    if (manifest !== undefined && !existsSync(join(to, "package.json"))) {
      const { imports, exports, main } = manifest
      // Under `module: commonjs` the compiler writes CommonJS whatever the `type` says, and Node would take the output by it.
      writeFileSync(join(to, "package.json"), JSON.stringify({ ...manifest, ...(imports === undefined ? {} : { imports: namesOutput(imports) }), ...(exports === undefined ? {} : { exports: namesOutput(exports) }), ...(typeof main === "string" ? { main: emittedName(main) } : {}), ...(allCommonJs ? { type: "commonjs" } : {}) }))
    }
    if (existsSync(join(from, "node_modules")) && !existsSync(join(to, "node_modules"))) layModules(realpathSync(join(from, "node_modules")), join(to, "node_modules"), sources, out)
  }
  const above = nearest(dirname(sources), "package.json")
  const walk = (at: string, typeAbove: unknown): void => {
    const [from, to] = [join(sources, at), join(out, at)]
    mkdirSync(to, { recursive: true })
    const manifest = manifestOf(from)
    const type = manifest === undefined ? typeAbove : manifest.type
    for (const entry of entriesOf(sources, at)) {
      const [source, target] = [join(from, entry.name), join(to, entry.name)]
      if (entry.isDirectory()) walk(join(at, entry.name), type)
      else if (entry.name === "package.json" || /\.[cm]?tsx?$/.test(entry.name) || existsSync(target)) continue
      else if (entry.isFile() && /\.(?:[cm]?js|json)$/.test(entry.name) && !(allCommonJs && type === "module" && entry.name.endsWith(".js"))) copyFileSync(source, target)
      else symlinkSync(source, target)
    }
    lay(from, to)
  }
  walk(".", above === undefined ? undefined : manifestOf(dirname(above))?.type)
  for (const name of ["package.json", "node_modules"]) {
    const found = nearest(sources, name)
    if (found !== undefined) lay(dirname(found), out)
  }
  if (!existsSync(join(out, "package.json"))) writeFileSync(join(out, "package.json"), '{"type":"commonjs"}\n')
}

/** The packages in `from`, for the output. One that is a link to a folder of the sources leads to its output: else Node would run its source, a second time beside the output. */
function layModules(from: string, to: string, sources: string, out: string): void {
  const root = `${realpathSync(sources)}/`
  const links = readdirSync(from, { withFileTypes: true }).map((entry) => {
    const own = join(from, entry.name)
    const real = existsSync(own) ? realpathSync(own) : undefined
    return { entry, own, inOut: entry.isSymbolicLink() && real?.startsWith(root) === true && !real.includes("/node_modules/") ? join(out, real.slice(root.length)) : undefined }
  })
  const scopes = links.filter(({ entry }) => entry.isDirectory() && entry.name.startsWith("@"))
  if (links.every(({ inOut }) => inOut === undefined) && scopes.length === 0) return symlinkSync(realpathSync(from), to)
  mkdirSync(to)
  for (const { entry, own, inOut } of links) {
    if (entry.isDirectory() && entry.name.startsWith("@")) layModules(own, join(to, entry.name), sources, out)
    else symlinkSync(inOut ?? own, join(to, entry.name))
  }
}

/** Compiles the project where it has a file that is no ES module, and says which file Node runs for each source. Never throws: a project whose compiler
 * gives nothing is run from its sources, as before, and the report names the files that then run in another form (T-P6-626). */
export async function emittedForm({ tsconfig, sources: root, notEs, work, repository, signal }: EmittedFormOptions): Promise<EmittedForm> {
  if (notEs.length === 0) return SOURCE_FORM
  const sources = resolve(root)
  const out = join(resolve(work), "js")
  const none = (why: string): EmittedForm => ({ ...SOURCE_FORM, sourcesRan: { why: `the project was not compiled to CommonJS: ${why}`, files: [...notEs].sort() } })
  try {
    const config = resolve(tsconfig)
    const folder = dirname(config)
    const compiler = nearest(folder, "node_modules/.bin/tsc") ?? join(repository, "node_modules/.bin/tsc")
    const ask = (...args: readonly string[]): Promise<Said> => run(compiler, args, folder, signal)
    const said = await ask("--version")
    const version = /Version (\d+)\.(\d+)/.exec(said.text)
    if (version === null) return none(`${compiler} says no version: ${firstLine(said)}`)
    const atLeast = (major: number, minor: number): boolean => Number(version[1]) > major || (Number(version[1]) === major && Number(version[2]) >= minor)
    // The files by their names: an `include`, a missing one and `${configDir}` count from the folder of the config that is read, which is ours.
    const shown = await ask("--showConfig", "-p", config)
    const roots = rootsOf(shown.text, folder)
    if (roots === undefined) return none(`${compiler} does not say the files of ${config}: ${firstLine(shown)}`)
    const { importsTs, ...inputs } = roots
    // The output would import files that it does not have.
    if (importsTs && !atLeast(5, 7)) return none(`TypeScript ${version[1]}.${version[2]} does not rewrite the \`.ts\` ending of an import (\`allowImportingTsExtensions\`)`)
    const own = join(resolve(work), "tsconfig.json")
    writeFileSync(own, JSON.stringify({
      extends: config,
      ...inputs,
      compilerOptions: {
        noEmit: false, emitDeclarationOnly: false, declaration: false, declarationMap: false, composite: false, incremental: false, noEmitOnError: false,
        sourceMap: false, inlineSourceMap: false, inlineSources: false, outDir: out, rootDir: sources,
        // The two would write into the project. With the first three the compiler says an error about the options above, and before TypeScript 7 `outFile` leaves no output.
        generateTrace: null, generateCpuProfile: null, outFile: null, declarationDir: null, tsBuildInfoFile: null,
        // The program is type-valid: it was extracted.
        ...(atLeast(5, 6) ? { noCheck: true } : {}),
        ...(atLeast(5, 7) ? { rewriteRelativeImportExtensions: true } : {}),
      },
    }))
    const listed = await ask("-p", own, "--listFilesOnly")
    const program = listed.text.split("\n").filter((line) => /^(?:\/|[A-Za-z]:[\\/]).*\.(?:[cm]?[jt]sx?|json)$/.test(line) && !line.includes("/node_modules/")).map((line) => resolve(line))
    const isInside = (path: string): boolean => path.startsWith(`${sources}/`)
    // The output of such a file would lie beside the output folder: for one, beside the source itself. The compiler writes it all the same.
    const outside = program.find((path) => !isInside(path) && (!isDeclaration(path) || JS_OF_DECLARATION.some((ending) => existsSync(path.replace(/\.d\.[cm]?ts$/, ending)))))
    if (outside !== undefined) return none(`${outside} is outside of ${sources}`)
    const files = program.filter((path) => isInside(path) && isCode(path)).map((path) => path.slice(sources.length + 1))
    if (files.length === 0) return none(`${compiler} does not say the files of the program: ${firstLine(listed)}`)
    const emitted = await ask("-p", own, "--pretty", "false")
    const outputOf = (file: string): string => join(out, emittedName(file))
    // One file without an output would be loaded from its source beside the output of the others, and a file that both load would be there twice.
    const missing = [...notEs.filter(isCode), ...files].find((file) => !existsSync(outputOf(file)))
    if (missing !== undefined) return none(`${missing} has no output${emitted.ok ? "" : `: ${firstLine(emitted)}`}`)
    // A file whose form its ending does not state: all of them are CommonJS modules, or the `package.json` beside each says it.
    const open = files.filter((file) => /\.tsx?$/.test(file))
    layBeside(sources, out, open.length > 0 && open.every((file) => notEs.includes(file)))
    const compiled = new Set(files)
    return { fileOf: (source) => { const path = resolve(source); return isInside(path) && compiled.has(path.slice(sources.length + 1)) ? outputOf(path.slice(sources.length + 1)) : source } }
  } catch (error) {
    return none(error instanceof Error ? error.message : String(error))
  }
}

const JS_OF_DECLARATION = [".js", ".cjs", ".mjs"]
const firstLine = (said: Said): string => said.text.split("\n")[0] ?? ""
/** The files of a config by full paths, from `tsc --showConfig`. TypeScript 7 names each file; an older one leaves out those that a pattern it shows finds.
 * A line with an error of the config can stand before the object. */
function rootsOf(text: string, folder: string): { readonly files: readonly string[]; readonly include: readonly string[]; readonly exclude: readonly string[]; readonly importsTs: boolean } | undefined {
  try {
    const { files = [], include = [], exclude, compilerOptions = {} } = JSON.parse(text.slice(text.search(/^\{/m), text.lastIndexOf("}") + 1)) as {
      readonly files?: readonly string[]; readonly include?: readonly string[]; readonly exclude?: readonly string[]; readonly compilerOptions?: { readonly outDir?: string; readonly declarationDir?: string; readonly allowImportingTsExtensions?: boolean }
    }
    const full = (paths: readonly string[]): readonly string[] => paths.map((path) => resolve(folder, path))
    // Without an `exclude` TypeScript leaves out what it wrote itself.
    return files.length + include.length === 0 ? undefined : { files: full(files), include: full(include), exclude: full(exclude ?? [compilerOptions.outDir, compilerOptions.declarationDir].flatMap((path) => path ?? [])), importsTs: compilerOptions.allowImportingTsExtensions === true }
  } catch {
    return undefined
  }
}
