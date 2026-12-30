/**
 * The program that the user runs, where TypeScript writes CommonJS for it (T-P6-627, EL-COMP-009 §8.6): Node's type stripping makes an ES module
 * of each file, so a project with files that TypeScript does not take for ES modules is run from the output of its own compiler, with its options.
 */
import { execFile } from "node:child_process"
import { mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

export interface EmittedForm {
  /** The file that Node runs for a source file: the emitted one, or the source where there is none. */
  readonly fileOf: (source: string) => string
  /** Why the sources are run and not the output. */
  readonly unavailable?: string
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

const run = (file: string, args: readonly string[], cwd: string, signal: AbortSignal | undefined): Promise<{ readonly ok: boolean; readonly text: string }> =>
  new Promise((done) => {
    execFile(file, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...(signal === undefined ? {} : { signal }) }, (error, stdout, stderr) => { done({ ok: error === null, text: `${stdout}${stderr}`.trim() || (error?.message ?? "") }) })
  })

/** The output finds the packages of the project where the sources do: each folder's `package.json` and `node_modules`, and the nearest ones above. */
function layPackages(sources: string, out: string, allCommonJs: boolean): void {
  const lay = (from: string, to: string): void => {
    const manifest = join(from, "package.json")
    if (existsSync(manifest) && !existsSync(join(to, "package.json"))) {
      const text = readFileSync(manifest, "utf8")
      mkdirSync(to, { recursive: true })
      // Under `module: commonjs` the compiler writes CommonJS whatever the `type` says, and Node would take the output by it.
      writeFileSync(join(to, "package.json"), allCommonJs ? JSON.stringify({ ...(JSON.parse(text) as object), type: "commonjs" }) : text)
    }
    if (existsSync(join(from, "node_modules")) && !existsSync(join(to, "node_modules"))) {
      mkdirSync(to, { recursive: true })
      symlinkSync(realpathSync(join(from, "node_modules")), join(to, "node_modules"))
    }
  }
  const walk = (at: string): void => {
    if (existsSync(join(out, at))) lay(join(sources, at), join(out, at))
    for (const entry of readdirSync(join(sources, at), { withFileTypes: true })) if (entry.isDirectory() && entry.name !== "node_modules" && !entry.name.startsWith(".")) walk(join(at, entry.name))
  }
  walk(".")
  for (const name of ["package.json", "node_modules"]) {
    const found = nearest(sources, name)
    if (found !== undefined) lay(dirname(found), out)
  }
  if (!existsSync(join(out, "package.json"))) writeFileSync(join(out, "package.json"), '{"type":"commonjs"}\n')
}

/** Compiles the project where it has a file that is no ES module, and says which file Node runs for each source. Never throws: a project whose compiler
 * gives nothing is run from its sources, as before, and the report names the files that then run in another form (T-P6-626). */
export async function emittedForm({ tsconfig, sources: root, notEs, work, repository, signal }: EmittedFormOptions): Promise<EmittedForm> {
  if (notEs.length === 0) return SOURCE_FORM
  const sources = resolve(root)
  const out = join(resolve(work), "js")
  const none = (why: string): EmittedForm => ({ ...SOURCE_FORM, unavailable: `the project was not compiled to CommonJS: ${why}` })
  try {
    const config = resolve(tsconfig)
    const compiler = nearest(dirname(config), "node_modules/.bin/tsc") ?? join(repository, "node_modules/.bin/tsc")
    const said = await run(compiler, ["--version"], dirname(config), signal)
    const version = /Version (\d+)\.(\d+)/.exec(said.text)
    if (version === null) return none(`${compiler} says no version: ${said.text.split("\n")[0] ?? ""}`)
    const atLeast = (major: number, minor: number): boolean => Number(version[1]) > major || (Number(version[1]) === major && Number(version[2]) >= minor)
    const own = join(resolve(work), "tsconfig.json")
    writeFileSync(own, JSON.stringify({
      extends: config,
      compilerOptions: {
        noEmit: false, emitDeclarationOnly: false, declaration: false, declarationMap: false, composite: false, incremental: false, noEmitOnError: false,
        sourceMap: false, inlineSourceMap: false, inlineSources: false, outDir: out, rootDir: sources,
        // The program is type-valid: it was extracted.
        ...(atLeast(5, 6) ? { noCheck: true } : {}),
        ...(atLeast(5, 7) ? { rewriteRelativeImportExtensions: true } : {}),
      },
    }))
    const emitted = await run(compiler, ["-p", own, "--pretty", "false"], dirname(config), signal)
    const inOut = (source: string): string | undefined => {
      const path = resolve(source)
      return path.startsWith(`${sources}/`) ? join(out, emittedName(path.slice(sources.length + 1))) : undefined
    }
    const hasOutput = (file: string): boolean => {
      const js = inOut(join(sources, file))
      return js !== undefined && existsSync(js)
    }
    const missing = notEs.find((file) => !/\.d\.[cm]?ts$/.test(file) && !hasOutput(file))
    if (missing !== undefined) return none(`${missing} has no output${emitted.ok ? "" : `: ${emitted.text.split("\n")[0] ?? ""}`}`)
    // A file whose form its ending does not state: all of them are CommonJS modules, or the `package.json` beside each says it.
    const open = compiled(sources, out).filter((file) => /\.tsx?$/.test(file))
    layPackages(sources, out, open.length > 0 && open.every((file) => notEs.includes(file)))
    return { fileOf: (source) => { const js = inOut(source); return js !== undefined && existsSync(js) ? js : source } }
  } catch (error) {
    return none(error instanceof Error ? error.message : String(error))
  }
}

/** The TypeScript files below `sources` that have an output, relative to it. */
function compiled(sources: string, out: string, at = ""): readonly string[] {
  return readdirSync(join(sources, at), { withFileTypes: true }).flatMap((entry) => {
    const path = at === "" ? entry.name : `${at}/${entry.name}`
    if (entry.isDirectory()) return entry.name === "node_modules" || entry.name.startsWith(".") ? [] : compiled(sources, out, path)
    return /\.[cm]?tsx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path) && existsSync(join(out, emittedName(path))) ? [path] : []
  })
}
