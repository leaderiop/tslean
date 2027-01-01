import { createHash } from "node:crypto"
import { readFileSync, readdirSync, readlinkSync, realpathSync, statSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { isDeepStrictEqual } from "node:util"
import { gunzipSync, gzipSync } from "node:zlib"
import { asWritten, decodeTsirProgram, withContentHash } from "@ts-lean/tsir"
import type { SourceSpan, TsirProgram } from "@ts-lean/tsir"

/** The recorded TSIR of the programs of the tests: what a request is, what names its recording, and how a recording is
 * stored. The reader of the tests is `recorded-tsir.ts`; the writer, the only one that runs the front end, is
 * `scripts/record-tsir.mjs`. This file runs no compiler and imports none.
 *
 * A recording is named by its CONTENT: the sha256 of the tsconfig, the options, the text of every file the program can
 * read, each `package.json` from there up to the root, and the name and version of every package it names and of all they
 * depend on. So an edited program has another name and its old recording answers for nothing, and two branches never
 * write different text to one name. What the name cannot hold is the front end itself:
 * `tests/recorded-tsir-fresh-*.test.ts` makes every recording again and compares it.
 *
 * Which files a program reads is decided here without TypeScript, by a rule that takes too many rather than too few:
 * every path a string literal of a file can mean, whether it is an import or not, but none that only a comment names. The
 * writer compares the set with the files and the packages TypeScript loaded and refuses to record a program that read one
 * outside it.
 *
 * The text of a recording is the same in every checkout: where the front end names the root of the program or the
 * repository by its absolute path, a recording has {@link ROOT} or {@link REPOSITORY}, and the reader puts back the path the
 * test knows ({@link decodeRecording}). A text that would hold such a path anywhere else is not written.
 *
 * A program outside the repository is its files and nothing around them. It may link to the packages installed in the
 * repository, as `node_modules` or a part of it; it is recorded with that link in place. */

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
  /** The packages of the repository such a program links to. */
  readonly installed?: {
    /** Each link: its path below the root, and what it points to, below the repository. */
    readonly links: Readonly<Record<string, string>>
    /** The packages the program names, as {@link programInputs} gives them. */
    readonly packages: readonly string[]
  }
}

/** `ExtractResult` of the front end, as it reads without the front end's own types. */
export interface RecordedExtract {
  readonly program: TsirProgram
  readonly outcomes: readonly { readonly decl: string; readonly status: "extracted" | "refused" | "reexport" | "typeOnly"; readonly codes: readonly string[]; readonly span?: SourceSpan }[]
  readonly exactnessFindings: readonly { readonly decl: string; readonly code: string; readonly message: string }[]
  readonly realmReliances: readonly { readonly decl: string; readonly assumption: string; readonly id: string; readonly span: SourceSpan; readonly note: string }[]
  readonly declaredTypes?: readonly { readonly package: string | null; readonly files: readonly string[] }[]
  readonly installedEffect?: readonly { readonly version: string; readonly compared: boolean }[]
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

/** Is `path` a `node_modules` directory, or in one? */
const inInstalled = (path: string): boolean => /(?:^|\/)node_modules(?:\/|$)/.test(path)

/** The files below `dir`, sorted, and the symbolic links. Installed packages are left out unless they are asked for. */
function walked(dir: string, installed: boolean): { readonly files: readonly string[]; readonly links: readonly string[] } {
  const files: string[] = []
  const links: string[] = []
  const walk = (at: string): void => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const path = join(at, entry.name)
      if (entry.name === "node_modules" && !installed) continue
      if (entry.isSymbolicLink()) links.push(path)
      else if (entry.isDirectory()) walk(path)
      else if (SOURCE.test(entry.name)) files.push(path)
    }
  }
  walk(dir)
  return { files: files.sort(), links: links.sort() }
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

/** `text` with a space for each comment: a path in one is no file of the program, and a fixture likes to name its test there.
 * Strings and templates stay as they are, for they hold the paths. A quote or a slash in a regular expression can be taken
 * for the start of one or of a comment; a file missed for that is one the writer refuses to record. */
const withoutComments = (text: string): string => text.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\[^]|[^`\\])*`|\/\/[^\n]*|\/\*[^]*?\*\//g, (match) => (match.startsWith("/") ? " " : match))

const EXTENSIONS = ["", ".ts", ".tsx", ".mts", ".cts", ".d.ts", ".d.mts", ".d.cts", ".js", ".jsx", ".mjs", ".cjs", ".json"]

/** Every file a path written in a source can mean: all of them, so a file that would come before another counts too. */
function meant(path: string): string[] {
  const stems = [path, path.replace(/\.([cm]?)jsx?$/, ""), join(path, "index")]
  return [...new Set([...stems.flatMap((stem) => EXTENSIONS.map((extension) => `${stem}${extension}`)), join(path, "package.json")])].filter((file) => SOURCE.test(file) && isFile(file))
}

/** The directory of the package `name` as Node finds it from `from`, in `top` or below. */
function packageDirectory(name: string, from: string, top: string): string | undefined {
  for (let dir = from; ; dir = dirname(dir)) {
    const place = join(dir, "node_modules", name)
    if (exists(join(place, "package.json"))) return place
    if (dir === top || dir === dirname(dir)) return undefined
  }
}

interface Manifest {
  readonly name?: string
  readonly version?: string
  readonly dependencies?: Readonly<Record<string, string>>
  readonly peerDependencies?: Readonly<Record<string, string>>
  readonly optionalDependencies?: Readonly<Record<string, string>>
}
const manifestOf = (place: string): Manifest => JSON.parse(readFileSync(join(place, "package.json"), "utf8")) as Manifest

/** `name@version` of the installed package that holds `path`, or undefined when none does. */
export function packageHolding(path: string): string | undefined {
  const [place, name] = /^.*\/node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(path) ?? []
  if (place === undefined) return undefined
  return `${name}@${exists(join(place, "package.json")) ? manifestOf(place).version : "unknown"}`
}

const packageName = (specifier: string): string => specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/")

/** What a program can read. */
export interface ProgramInputs {
  /** The files below the root, by path with their text. */
  readonly files: ReadonlyMap<string, string>
  /** `name@version` of each package the program names, of its `@types`, and of all they depend on; `name@absent` for one
   * that is not installed: its absence is part of the program. */
  readonly packages: readonly string[]
  /** Files it names outside the root. */
  readonly outside: readonly string[]
}

export function programInputs(tsconfig: string, root: string = REPO): ProgramInputs {
  const files = new Map<string, string>()
  const packages = new Set<string>()
  const outside = new Set<string>()
  const pending: string[] = []
  const paths: { readonly dir: string; readonly pattern: string; readonly targets: readonly string[] }[] = []
  /** A file outside the root is no input: the front end refuses a program that reads one (TSL-E005), and so does the writer. */
  const add = (path: string): void => {
    const name = below(root, path)
    if (name === undefined) return void outside.add(path)
    if (files.has(name)) return
    files.set(name, readFileSync(path, "utf8"))
    pending.push(path)
  }
  /** Everything below `dir`. A link is an error: the name would hold neither where it points nor what is there. */
  const addBelow = (dir: string): void => {
    const { files: found, links } = walked(dir, false)
    if (links.length > 0) throw new Error(`${tsconfig}: ${links.join(", ")} is a symbolic link, which a recorded program cannot have`)
    found.forEach(add)
  }
  /** TypeScript takes the module kind of a file, and what `#name` means in it, from a `package.json` above it. */
  const manifestsAbove = (dir: string): void => {
    for (let at = dir; at === root || below(root, at) !== undefined; at = dirname(at)) if (isFile(join(at, "package.json"))) add(join(at, "package.json"))
  }
  const places = new Set<string>()
  const addPackage = (name: string, from: string): void => {
    // Installed packages are links into a store: what they depend on is looked up from there.
    const top = [root, REPO].find((dir) => from === dir || below(dir, from) !== undefined) ?? "/"
    const types = name.startsWith("@types/") ? [] : [`@types/${name.replace(/^@/, "").replace("/", "__")}`]
    const found = [name, ...types].flatMap((candidate) => packageDirectory(candidate, from, top) ?? [])
    if (found.length === 0) packages.add(`${name}@absent`)
    for (const place of found.map((path) => realpathSync(path))) {
      if (places.has(place)) continue
      places.add(place)
      const manifest = manifestOf(place)
      packages.add(packageHolding(place) ?? `${manifest.name}@${manifest.version}`)
      for (const dependency of Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies, ...manifest.optionalDependencies })) addPackage(dependency, place)
    }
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
      else if (exists(start)) addBelow(start)
    }
    for (const type of parsed.compilerOptions?.types ?? []) addPackage(packageName(type), dir)
    for (const [pattern, targets] of Object.entries(parsed.compilerOptions?.paths ?? {})) paths.push({ dir, pattern, targets })
    return selects
  }
  const entry = resolve(root, tsconfig)
  if (!isFile(entry)) throw new Error(`${tsconfig}: no such tsconfig`)
  if (!config(entry)) addBelow(dirname(entry))
  for (let path = pending.pop(); path !== undefined; path = pending.pop()) {
    // A config is read above. A `package.json` names files too, those of the whole package it is of, and no program reads
    // them all: one that reads any (`#name`, its own name) is refused by the writer.
    if (configs.has(path) || basename(path) === "package.json") continue
    manifestsAbove(dirname(path))
    const whole = files.get(below(root, path)!)!
    // In JavaScript TypeScript reads the types of the comments, and follows the imports in them.
    const text = /\.[cm]?jsx?$/.test(path) ? whole : withoutComments(whole)
    const dir = dirname(path)
    for (const [, literal] of text.matchAll(/["'`](\.{1,2}(?:\/[^"'`\n]*)?)["'`]/g)) for (const file of meant(resolve(dir, literal!))) add(file)
    for (const [, literal] of whole.matchAll(/<reference\s+path\s*=\s*["']([^"']+)["']/g)) for (const file of meant(resolve(dir, literal!))) add(file)
    // The two forms of a reference are comments.
    for (const [, types] of whole.matchAll(/<reference\s+types\s*=\s*["']([^"'\n]+)["']/g)) if (!types!.startsWith(".")) addPackage(packageName(types!), dir)
    for (const [, specifier] of text.matchAll(/(?:\bfrom|\bimport|\brequire|\bmodule)\s*\(?\s*["']([^."'\n][^"'\n]*)["']/g)) {
      for (const { dir: base, pattern, targets } of paths) {
        const [before, after = ""] = pattern.split("*") as [string, string?]
        if (pattern.includes("*") ? !specifier!.startsWith(before) || !specifier!.endsWith(after) : pattern !== specifier) continue
        const star = pattern.includes("*") ? specifier!.slice(before.length, specifier!.length - after.length) : ""
        for (const target of targets) for (const file of meant(resolve(base, target.replace("*", star)))) add(file)
      }
      if (!specifier!.startsWith("node:")) addPackage(packageName(specifier!), dir)
    }
  }
  return { files, packages: [...packages].sort(), outside: [...outside].sort() }
}

/** A program that is not in the repository: every file below its root, copies of packages too, and its links to the packages
 * installed in the repository. Another link, or a text that names a place of this machine, would make it a program that
 * no other checkout has. */
function programOfRoot(tsconfig: string, root: string): Pick<ProgramRequest, "files" | "installed"> {
  const { files, links } = walked(root, true)
  const texts = Object.fromEntries(files.map((file) => [below(root, file)!, readFileSync(file, "utf8")]))
  for (const [file, text] of Object.entries(texts)) for (const place of [root, REPO]) if (naming(place).test(text)) throw new Error(`${file} of ${tsconfig} names ${place} by its absolute path, which is another one in the next run or checkout: write it relative`)
  const targets = links.map((link): [string, string] => {
    const target = below(REPO, resolve(dirname(link), readlinkSync(link)))
    if (target === undefined || !inInstalled(target) || !inInstalled(below(root, link)!) || !exists(link)) throw new Error(`${link} of ${tsconfig} is a symbolic link, but not one from its node_modules to packages installed in ${REPO}: a recorded program cannot have it`)
    return [below(root, link)!, target]
  })
  const { packages, outside } = programInputs(tsconfig, root)
  if (outside.length > 0) throw new Error(`${tsconfig} names ${outside.join(", ")} outside its root ${root}: its recording would be made without it`)
  return { files: texts, ...(targets.length === 0 ? {} : { installed: { links: Object.fromEntries(targets), packages } }) }
}

/** The request for `tsconfig` (relative to `root`, or absolute below it) with its options in one order. A helper may give
 * the repository itself as `root`: its programs are found where they are. */
export function programRequest(tsconfig: string, options: ProgramOptions & { readonly root?: string } = {}): ProgramRequest {
  const root = options.root === undefined ? REPO : resolve(options.root)
  const path = below(root, resolve(root, tsconfig))
  if (path === undefined) throw new Error(`${tsconfig} is outside ${root}`)
  return {
    tsconfig: path,
    ...(options.onlyModule === undefined ? {} : { onlyModule: options.onlyModule }),
    ...(options.keepReceiverMutation === undefined ? {} : { keepReceiverMutation: options.keepReceiverMutation }),
    ...(options.illTyped === undefined ? {} : { illTyped: options.illTyped }),
    ...(root === REPO ? {} : programOfRoot(path, root)),
  }
}

/** The name of the recording that answers `request`: the hash of everything named above. The whole request is in it, so
 * two requests with one name are equal. */
export function recordingName(request: ProgramRequest, root: string = REPO): string {
  const { files: own, ...rest } = request
  const { files, packages } = own === undefined ? programInputs(request.tsconfig, root) : { files: new Map(Object.entries(own)), packages: [] }
  const texts = [...files].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, text]) => [path, sha256(text)])
  return sha256(JSON.stringify([FORMAT, own === undefined ? "of the repository" : "of its own files", Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)), texts, packages]))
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

/** What stands in a recording for the root of the program, and for the repository of a program that is not in it. */
export const ROOT = "<root>"
export const REPOSITORY = "<repository>"
/** Where the front end ran, or where the test that reads has its program. */
export interface Places {
  readonly root: string
  readonly repository: string
}

/** Finds `place` as a whole path, not the start of a longer name beside it. */
export const naming = (place: string): RegExp => new RegExp(`${place.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}(?![\\w-]|\\.\\w)`, "g")

/** `recording` with `change` made in each text in which the front end names a place by its absolute path: the
 * messages. The content hash is over those of the program too, so it is made again. */
function inTexts(recording: Recording, change: (text: string) => string): Recording {
  const inMessages = <Row extends { readonly message: string }>(rows: readonly Row[]): readonly Row[] => rows.map((row) => ({ ...row, message: change(row.message) }))
  if ("refused" in recording) return { refused: inMessages(recording.refused) }
  const { program, exactnessFindings } = recording.result
  const { contentHash: _, ...old } = program
  const changed = { ...old, diagnostics: inMessages(program.diagnostics) }
  return { result: { ...recording.result, program: isDeepStrictEqual(changed, old) ? program : withContentHash(changed), exactnessFindings: inMessages(exactnessFindings) } }
}

/** TypeScript cuts a long type in a message. Where it cuts depends on the length of the paths before: is `text` cut, and does it name `place` or the start of it? */
export const isCutAtPath = (text: string, place: string): boolean =>
  text.includes("...") && (naming(place).test(text) || Array.from(place, (_, i) => `"${place.slice(0, i + 1)}...`).some((start) => text.includes(start)))
function cutAtPath(recording: Recording, place: string): string | undefined {
  const messages = "refused" in recording ? recording.refused : [...recording.result.program.diagnostics, ...recording.result.exactnessFindings]
  return messages.find(({ message }) => isCutAtPath(message, place))?.message
}

/** `recording` as it is written: a type that several paths lead to has a declaration (T-P6-382), where the front end has one object. */
const written = (recording: Recording): Recording => ("refused" in recording ? recording : { result: { ...recording.result, program: asWritten(recording.result.program) } })

/** The text of a recording: one line, its keys as the front end wrote them, so a reader sees what the test saw before.
 * It stands for the front end's own objects in a test: throws when something of them is lost on the way, and when the
 * text would be another one in another place. */
export function recordingText(request: ProgramRequest, recording: Recording, places: Places): string {
  const { root, repository } = places
  for (const place of [root, repository]) {
    const message = cutAtPath(recording, place)
    if (message !== undefined) throw new Error(`${request.tsconfig}: TypeScript cut a message that names a file by its absolute path, so its text depends on the checkout: ${message}`)
  }
  const neutral = inTexts(recording, (text) => text.replace(naming(root), ROOT).replace(naming(repository), REPOSITORY))
  const text = `${JSON.stringify({ format: FORMAT, request, ...written(neutral) })}\n`
  for (const place of [root, repository]) {
    // what is beside the place is of this machine as well
    const beside = dirname(place) === "/" ? undefined : `${dirname(place)}/`
    if (naming(place).test(text) || (beside !== undefined && text.includes(beside))) throw new Error(`${request.tsconfig}: its recording would name ${beside ?? place}, a place of this machine, outside the messages`)
  }
  const again = decodeRecording(text, places)
  if (!isDeepStrictEqual({ ...again, recording: written(again.recording) }, { request, recording: written(recording) })) throw new Error(`${request.tsconfig}: the recording does not read back as what the front end gave`)
  return text
}

// Compressed: 316 programs are 66 MB of JSON and 4 MB so. The bytes depend on the zlib of the running Node, so
// everything compares texts, never files.
export const packRecording = (text: string): Uint8Array => gzipSync(text, { level: 9 })
export const unpackRecording = (bytes: Uint8Array): string => gunzipSync(bytes).toString("utf8")

/** A recording's request and what it answers, through the strict decoder of the TSIR border (EL-COMP-005 §8.2). With
 * `places`, a path reads as the front end gives it for a program there. */
export function decodeRecording(text: string, places: Places = { root: ROOT, repository: REPOSITORY }): { readonly request: ProgramRequest; readonly recording: Recording } {
  const document = JSON.parse(text) as { readonly format: string; readonly request: ProgramRequest } & { readonly result?: RecordedExtract; readonly refused?: readonly ProjectError[] }
  if (document.format !== FORMAT) throw new Error(`a recording of format ${document.format}, not ${FORMAT}`)
  const answer = (recording: Recording) => ({ request: document.request, recording: inTexts(recording, (part) => part.replaceAll(ROOT, () => places.root).replaceAll(REPOSITORY, () => places.repository)) })
  if (document.refused !== undefined) return answer({ refused: document.refused })
  if (document.result === undefined) throw new Error("a recording with neither a result nor a refusal")
  return answer({ result: { ...document.result, program: decodeTsirProgram(document.result.program) } })
}
