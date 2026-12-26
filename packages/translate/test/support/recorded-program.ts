import { createHash } from "node:crypto"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { isDeepStrictEqual } from "node:util"
import { gunzipSync, gzipSync } from "node:zlib"
import { decodeTsirProgram } from "@ts-lean/tsir"
import type { SourceSpan, TsirProgram } from "@ts-lean/tsir"

/** The recorded TSIR of the programs of the tests: what a request is, what names its recording, and how a recording is
 * stored. The reader of the tests is `recorded-tsir.ts`; the writer, the only one that runs the front end, is
 * `scripts/record-tsir.mjs`. This file runs no compiler and imports none.
 *
 * A recording is named by its CONTENT: the sha256 of the tsconfig, the options, the text of every file the program can
 * read and the name and version of every package it names. So an edited program has another name and its old recording
 * answers for nothing, and two branches never write different text to one name. What the name cannot hold is the front
 * end itself: `tests/recorded-tsir-fresh.test.ts` makes every recording again and compares it.
 *
 * Which files a program reads is decided here without TypeScript, by a rule that takes too many rather than too few:
 * every path a string literal of a file can mean, whether it is an import or not. The writer compares the set with the
 * files TypeScript loaded and refuses to record a program that read a file outside it. */

const FORMAT = "recorded-tsir/1"
export const RECORD_COMMAND = "node scripts/record-tsir.mjs"
export const REPO = resolve(import.meta.dirname, "../../../..")
/** The directory of the recordings: `<name>.json.gz`, and `requests/<package>/<test>.json`, what each test file asks for. */
export const RECORDED_DIR = "packages/translate/test/recorded"

/** What a test may ask of the front end beside the program. */
export interface ProgramOptions {
  /** Lower only the module at this path (`FrontExtractOptions.onlyModule`). */
  readonly onlyModule?: string
  /** `FrontExtractOptions.keepReceiverMutation`. */
  readonly keepReceiverMutation?: true
  /** The program is one TypeScript rejects on purpose: extract it all the same. Refused for a program TypeScript accepts,
   * and a file that asks for it is on the list of `scripts/check-extract-callers.mjs`. */
  readonly illTyped?: true
}

/** One request: a program of the repository by its tsconfig, or one a test wrote elsewhere, with all of its files. */
export interface ProgramRequest extends ProgramOptions {
  readonly tsconfig: string
  /** The files of a program outside the repository, by their path below its root. */
  readonly files?: Readonly<Record<string, string>>
}

/** `ExtractResult` of the front end, as it reads without the front end's own types. */
export interface RecordedExtract {
  readonly program: TsirProgram
  readonly outcomes: readonly { readonly decl: string; readonly status: "extracted" | "refused" | "reexport" | "typeOnly"; readonly codes: readonly string[]; readonly span?: SourceSpan }[]
  readonly exactnessFindings: readonly { readonly decl: string; readonly code: string; readonly message: string }[]
  readonly realmReliances: readonly { readonly decl: string; readonly assumption: string; readonly id: string; readonly span: SourceSpan; readonly note: string }[]
}
export type ProjectError = { readonly code: string; readonly message: string; readonly span: SourceSpan }
/** What the front end made of the program: a result, or the errors for which it refused the project. */
export type Recording = { readonly result: RecordedExtract } | { readonly refused: readonly ProjectError[] }

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")
const isFile = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isFile() === true
export const exists = (path: string): boolean => statSync(path, { throwIfNoEntry: false }) !== undefined
/** `path` below `root`, or undefined when it is not there. */
export const below = (root: string, path: string): string | undefined => (path.startsWith(`${root}/`) ? path.slice(root.length + 1) : undefined)

const SOURCE = /\.(?:[cm]?[jt]sx?|json)$/

/** The files below `dir`, relative to `root`, sorted. Installed packages are left out unless they are asked for. */
function filesBelow(root: string, dir: string, installed: boolean): string[] {
  const found: string[] = []
  const walk = (at: string): void => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const path = join(at, entry.name)
      if (entry.isDirectory()) {
        if (installed || entry.name !== "node_modules") walk(path)
      } else if (SOURCE.test(entry.name)) found.push(path.slice(root.length + 1))
    }
  }
  walk(dir)
  return found.sort()
}

interface Config {
  readonly extends?: string | readonly string[]
  readonly files?: readonly string[]
  readonly include?: readonly string[]
  readonly compilerOptions?: { readonly types?: readonly string[]; readonly paths?: Readonly<Record<string, readonly string[]>> }
}

/** A tsconfig is JSON with comments and trailing commas. */
function parseConfig(text: string, name: string): Config {
  const keep = (match: string): string => (match.startsWith('"') ? match : "")
  const json = text.replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, keep).replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, keep)
  try {
    return JSON.parse(json) as Config
  } catch (error) {
    throw new Error(`${name}: not a tsconfig: ${String(error)}`)
  }
}

const EXTENSIONS = ["", ".ts", ".tsx", ".mts", ".cts", ".d.ts", ".d.mts", ".d.cts", ".js", ".jsx", ".mjs", ".cjs", ".json"]

/** Every file a path written in a source can mean: all of them, so a file that would come before another counts too. */
function meant(path: string): string[] {
  const stems = [path, path.replace(/\.([cm]?)jsx?$/, ""), join(path, "index")]
  return [...new Set(stems.flatMap((stem) => EXTENSIONS.map((extension) => `${stem}${extension}`)))].filter((file) => SOURCE.test(file) && isFile(file))
}

/** The directory of the package `name` as Node finds it from `from`. */
function packageDirectory(name: string, from: string): string | undefined {
  for (let dir = from; ; dir = dirname(dir)) {
    const place = join(dir, "node_modules", name)
    if (exists(join(place, "package.json"))) return place
    if (dir === dirname(dir)) return undefined
  }
}

/** `name@version` of an installed package, and of one that is not there: its absence is part of the program. */
function packageVersion(name: string, from: string): string {
  const place = packageDirectory(name, from) ?? packageDirectory(`@types/${name.replace(/^@/, "").replace("/", "__")}`, from)
  return `${name}@${place === undefined ? "absent" : (JSON.parse(readFileSync(join(place, "package.json"), "utf8")) as { readonly version?: string }).version}`
}

const packageName = (specifier: string): string => specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/")

/** The files of the repository a program can read, by path with their text, and the packages it names. */
export function programInputs(tsconfig: string, root: string = REPO): { readonly files: ReadonlyMap<string, string>; readonly packages: readonly string[] } {
  const files = new Map<string, string>()
  const packages = new Set<string>()
  const pending: string[] = []
  const paths: { readonly dir: string; readonly pattern: string; readonly targets: readonly string[] }[] = []
  /** A file outside the root is left out: the front end refuses a program that reads one (TSL-E005), and so does the writer. */
  const add = (path: string): void => {
    const name = below(root, path)
    if (name === undefined || files.has(name)) return
    files.set(name, readFileSync(path, "utf8"))
    pending.push(path)
  }
  const configs = new Set<string>()
  /** Reads a config and what it extends. The nearest `files` or `include` wins in TypeScript; here all of them count. */
  const config = (path: string): boolean => {
    if (configs.has(path)) return false
    configs.add(path)
    const dir = dirname(path)
    const name = below(root, path)
    if (name === undefined) throw new Error(`${path} is outside ${root}`)
    add(path)
    const parsed = parseConfig(files.get(name)!, name)
    let selects = parsed.files !== undefined || parsed.include !== undefined
    for (const base of [parsed.extends ?? []].flat()) {
      if (!base.startsWith(".")) throw new Error(`${name}: extends ${base}, which is no file beside it; a recorded program names its base by a relative path`)
      const file = [base, `${base}.json`].map((candidate) => resolve(dir, candidate)).find(isFile)
      if (file === undefined) throw new Error(`${name}: extends ${base}, which does not exist`)
      selects = config(file) || selects
    }
    for (const file of parsed.files ?? []) if (isFile(resolve(dir, file))) add(resolve(dir, file))
    for (const pattern of parsed.include ?? []) {
      // Everything below the directory before the first wildcard, whatever the wildcard selects of it.
      const fixed = pattern.split("/")
      const wildcard = fixed.findIndex((part) => /[*?]/.test(part))
      const start = resolve(dir, ...(wildcard < 0 ? fixed : fixed.slice(0, wildcard)))
      if (isFile(start)) add(start)
      else if (exists(start)) for (const file of filesBelow(root, start, false)) add(join(root, file))
    }
    for (const type of parsed.compilerOptions?.types ?? []) packages.add(packageVersion(packageName(type), dir))
    for (const [pattern, targets] of Object.entries(parsed.compilerOptions?.paths ?? {})) paths.push({ dir, pattern, targets })
    return selects
  }
  const entry = resolve(root, tsconfig)
  if (!isFile(entry)) throw new Error(`${tsconfig}: no such tsconfig`)
  if (!config(entry)) for (const file of filesBelow(root, dirname(entry), false)) add(join(root, file))
  for (let path = pending.pop(); path !== undefined; path = pending.pop()) {
    if (configs.has(path)) continue
    const text = files.get(below(root, path)!)!
    const dir = dirname(path)
    for (const [, literal] of text.matchAll(/["'`](\.{1,2}(?:\/[^"'`\n]*)?)["'`]/g)) for (const file of meant(resolve(dir, literal!))) add(file)
    for (const [, literal] of text.matchAll(/<reference\s+path\s*=\s*["']([^"']+)["']/g)) for (const file of meant(resolve(dir, literal!))) add(file)
    for (const [, specifier] of text.matchAll(/(?:\bfrom|\bimport|\brequire|\bmodule|<reference\s+types\s*=)\s*\(?\s*["']([^."'\n][^"'\n]*)["']/g)) {
      for (const { dir: base, pattern, targets } of paths) {
        const [before, after = ""] = pattern.split("*") as [string, string?]
        if (pattern.includes("*") ? !specifier!.startsWith(before) || !specifier!.endsWith(after) : pattern !== specifier) continue
        const star = pattern.includes("*") ? specifier!.slice(before.length, specifier!.length - after.length) : ""
        for (const target of targets) for (const file of meant(resolve(base, target.replace("*", star)))) add(file)
      }
      if (!specifier!.startsWith("node:")) packages.add(packageVersion(packageName(specifier!), dir))
    }
  }
  return { files, packages: [...packages].sort() }
}

/** The files of a program that is not in the repository: all of them below its root, its installed packages too. */
export function filesOfRoot(root: string): Readonly<Record<string, string>> {
  return Object.fromEntries(filesBelow(root, root, true).map((file) => [file, readFileSync(join(root, file), "utf8")]))
}

/** The request for `tsconfig` (relative to `root`, or absolute below it) with its options in one order. */
export function programRequest(tsconfig: string, options: ProgramOptions & { readonly root?: string } = {}): ProgramRequest {
  const root = options.root === undefined ? REPO : resolve(options.root)
  const path = below(root, resolve(root, tsconfig))
  if (path === undefined) throw new Error(`${tsconfig} is outside ${root}`)
  return {
    tsconfig: path,
    ...(options.onlyModule === undefined ? {} : { onlyModule: options.onlyModule }),
    ...(options.keepReceiverMutation === undefined ? {} : { keepReceiverMutation: options.keepReceiverMutation }),
    ...(options.illTyped === undefined ? {} : { illTyped: options.illTyped }),
    ...(options.root === undefined ? {} : { files: filesOfRoot(root) }),
  }
}

/** The name of the recording that answers `request`: the hash of everything named above. */
export function recordingName(request: ProgramRequest, root: string = REPO): string {
  const { files: own, ...rest } = request
  const { files, packages } = own === undefined ? programInputs(request.tsconfig, root) : { files: new Map(Object.entries(own)), packages: [] }
  const texts = [...files].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, text]) => [path, sha256(text)])
  return sha256(JSON.stringify([FORMAT, Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)), texts, packages]))
}

/** What a test file asks for: a program of the repository by its request, one from elsewhere by its recording, which
 * holds its files. An edit of a program of the repository does not change the list. */
export type Asked = ProgramRequest | { readonly recording: string }
export const asked = (request: ProgramRequest, name: string): Asked => (request.files === undefined ? request : { recording: name })
export const askedKey = (entry: Asked): string => JSON.stringify(Object.entries(entry).sort(([a], [b]) => (a < b ? -1 : 1)))

/** Where the list of the test file `packages/<pkg>/test/<name>.test.ts` is, below the directory of the recordings. */
export function requestsFile(test: string): string {
  const [, pkg, name] = /^packages\/([^/]+)\/test\/(.+)\.test\.ts$/.exec(test) ?? []
  if (name === undefined) throw new Error(`${test} is no test file of a package (packages/<package>/test/<name>.test.ts)`)
  return `requests/${pkg}/${name}.json`
}
/** The test file a list belongs to. */
export const testOfRequests = (file: string): string => file.replace(/^requests\/([^/]+)\/(.+)\.json$/, "packages/$1/test/$2.test.ts")

export const recordingFile = (name: string): string => `${name}.json.gz`

/** The text of a recording: one line, its keys as the front end wrote them, so a reader sees what the test saw before.
 * It stands for the front end's own objects in a test: throws when something of them is lost on the way. */
export function recordingText(request: ProgramRequest, recording: Recording): string {
  const text = `${JSON.stringify({ format: FORMAT, request, ...recording })}\n`
  if (!isDeepStrictEqual(decodeRecording(text), { request, recording })) throw new Error(`${request.tsconfig}: the recording does not read back as what the front end gave`)
  return text
}

// Compressed: 316 programs are 66 MB of JSON and 4 MB so. The bytes depend on the zlib of the running Node, so
// everything compares texts, never files.
export const packRecording = (text: string): Uint8Array => gzipSync(text, { level: 9 })
export const unpackRecording = (bytes: Uint8Array): string => gunzipSync(bytes).toString("utf8")

/** A recording's request and what it answers, through the strict decoder of the TSIR border (EL-COMP-005 §8.2). */
export function decodeRecording(text: string): { readonly request: ProgramRequest; readonly recording: Recording } {
  const document = JSON.parse(text) as { readonly format: string; readonly request: ProgramRequest } & { readonly result?: RecordedExtract; readonly refused?: readonly ProjectError[] }
  if (document.format !== FORMAT) throw new Error(`a recording of format ${document.format}, not ${FORMAT}`)
  if (document.refused !== undefined) return { request: document.request, recording: { refused: document.refused } }
  if (document.result === undefined) throw new Error("a recording with neither a result nor a refusal")
  return { request: document.request, recording: { result: { ...document.result, program: decodeTsirProgram(document.result.program) } } }
}
