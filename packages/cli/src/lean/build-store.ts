import { createHash, randomBytes } from "node:crypto"
import { chmodSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { userInfo } from "node:os"
import { dirname, join } from "node:path"
import { emptyKeptLibrary, giveUpKeptLibrary, settleKeptLibrary } from "./kept-library.ts"
import { exists } from "./lakefile.ts"

/** What was built of a package, kept for the next run (T-P6-517): a folder for each key, with the files of the build and a list of
 * them. The key says all that the build could see of the project (`buildKey`), so what lies under it is what a new build would make,
 * whoever asks. Only `verify` writes here, after a build behind the wall that began with an empty folder. What is read is hashed as it
 * is copied, and Lake then holds it against the sources as it does everywhere.
 *
 * An entry that is broken, of another key, or that holds a file which does not belong to the package, is a miss, and is removed. */

/** Changes with the form of an entry or of a key. */
const FORM = "ts-lean-build/2"
/** As in a repository, so that the mark of a run without a wall (`kept-library.ts`) means the entries here. */
const ENTRIES = ".lake/build"
const LIST = "list.json"
const FILES = "files"
/** What all entries together may take. */
const BOUND = 2 ** 30
/** Every copy has the same mode and time: a build sees neither those of the user's file nor when it was copied. */
const MODE = 0o644
const TIME = new Date("2000-01-01T00:00:00Z")

const codeOf = (error: unknown): string => (error as { readonly code?: string }).code ?? ""
export const digest = (data: Uint8Array | string): string => createHash("sha256").update(typeof data === "string" ? new TextEncoder().encode(data) : data).digest("hex")

/** A file by its path from the folder of the list, with the SHA-256 of its content. */
export interface Listed {
  readonly path: string
  readonly sha256: string
  readonly size: number
}

/** The text that stands for a list: the same for the same files, in whatever order they were found. */
export const listText = (files: readonly Listed[]): string =>
  files.map((f) => `${f.sha256} ${f.size} ${JSON.stringify(f.path)}`).sort().join("\n")

/** What a build sees of the project. */
export interface BuildInput {
  /** The version of Lean with its commit and its target, which names the system and the processor. */
  readonly lean: string
  /** The rules of the wall (`Wall.rules`). */
  readonly wall: string
  /** What Lake is asked, and with which environment. */
  readonly command: readonly string[]
  /** The files of the package itself, the lakefile that we wrote among them. */
  readonly own: readonly Listed[]
  /** Each package that it sees, by its place, with all that lies there: sources, and compiled files by their path in the build folder.
   * Lake believes the `.hash` file beside a compiled one, which the code of that package can write, so its key would not be enough
   * (a868d9042a7000864). */
  readonly seen: ReadonlyMap<string, { readonly own: readonly Listed[]; readonly built: readonly Listed[] }>
}

/** Texts one after the other, each after its length: two lists of texts never give one. */
const joined = (texts: readonly string[]): string => texts.map((text) => `${text.length}:${text}`).join("")

/** Every file is there with what it is to the build, a source or a compiled one of which package: the two have paths from different
 * folders, and a source can have the path of a compiled file (a23725fad9c9aea9e). */
export function buildKey({ lean, wall, command, own, seen }: BuildInput): string {
  const files = (role: readonly string[], list: readonly Listed[]): readonly string[] => list.map((f) => joined([...role, f.path, String(f.size), f.sha256]))
  return digest(joined([FORM, lean, wall, joined(command), joined([
    ...files(["own"], own),
    ...[...seen].flatMap(([place, each]) => [joined(["place", place]), ...files(["source of", place], each.own), ...files(["compiled of", place], each.built)]),
  ].sort())]))
}

/** Whether a build folder of a package with `modules` can have this file: one that Lake or Lean makes for one of them. */
export function ownFile(modules: ReadonlySet<string>): (path: string) => boolean {
  const stems = new Set([...modules].flatMap((name) => ["lib/lean", "ir"].map((dir) => `${dir}/${name.split(".").join("/")}`)))
  return (path) => stems.has(path.replace(/\.[^/]*$/, ""))
}

class Unfit extends Error {}

/** Every file below `dir`, by its path, sorted. A link, a pipe or a folder without a file is {@link Unfit}: an empty folder counts too,
 * because Lean takes the first folder that has the name of a library. */
function walk(dir: string, inside = ""): readonly string[] {
  const entries = readdirSync(join(dir, inside), { withFileTypes: true })
  if (entries.length === 0) throw new Unfit(`${inside === "" ? dir : inside} is empty`)
  return entries.flatMap((entry) => {
    const path = inside === "" ? entry.name : `${inside}/${entry.name}`
    if (entry.isDirectory()) return walk(dir, path)
    if (!entry.isFile()) throw new Unfit(`${path} is no file`)
    return [path]
  }).sort()
}

const written = (to: string, path: string, data: Uint8Array): Listed => {
  const at = join(to, path)
  mkdirSync(dirname(at), { recursive: true })
  writeFileSync(at, data)
  chmodSync(at, MODE)
  utimesSync(at, TIME, TIME)
  return { path, sha256: digest(data), size: data.length }
}

/** Copies the files at `paths` from `from` to the folder `to`; the list of what was copied. */
export const copyListed = (from: string, to: string, paths: readonly string[]): readonly Listed[] => paths.map((path) => written(to, path, readFileSync(join(from, path))))

/** Writes files into the folder `to`, each by its text, as {@link copyListed} would. */
export const writeListed = (to: string, files: Readonly<Record<string, string>>): readonly Listed[] => Object.entries(files).map(([path, text]) => written(to, path, new TextEncoder().encode(text)))

/** The files below `dir` with their hashes, or `null` when something else lies there too. */
export function listOf(dir: string): readonly Listed[] | null {
  try {
    return walk(dir).map((path) => {
      const data = readFileSync(join(dir, path))
      return { path, sha256: digest(data), size: data.length }
    })
  } catch (error) {
    if (!(error instanceof Unfit)) throw error
    return null
  }
}

function readList(dir: string, key: string): readonly Listed[] {
  let doc: unknown
  try {
    doc = JSON.parse(readFileSync(join(dir, LIST), "utf8"))
  } catch (error) {
    if (codeOf(error) === "ENOENT") throw error
    throw new Unfit(`${LIST} cannot be read`)
  }
  const { form, key: named, files } = (typeof doc === "object" && doc !== null ? doc : {}) as { readonly form?: unknown; readonly key?: unknown; readonly files?: unknown }
  if (form !== FORM || named !== key || !Array.isArray(files)) throw new Unfit(`${LIST} is not that of ${key}`)
  return (files as readonly Partial<Listed>[]).map((f) => {
    if (typeof f?.path !== "string" || typeof f.sha256 !== "string" || typeof f.size !== "number") throw new Unfit(`${LIST} has no file in a line`)
    return { path: f.path, sha256: f.sha256, size: f.size }
  })
}

const isKey = (name: string): boolean => /^[0-9a-f]{64}$/.test(name)
const removed = (path: string): void => rmSync(path, { recursive: true, force: true })
/** A fault of the store costs a build, never the run: what the file system refuses here is no error of `verify`. */
const isFault = (error: unknown): boolean => error instanceof Unfit || codeOf(error) !== ""
/** Removes an entry, if the system lets us. */
const dropped = (path: string): void => {
  try {
    removed(path)
  } catch (error) {
    if (!isFault(error)) throw error
  }
}

export interface BuildStore {
  /** Puts what was built under `key` into the new folder `to`: true, or false when it is not there or does not fit. */
  readonly take: (key: string, to: string, belongs: (path: string) => boolean) => boolean
  /** Keeps the build folder `from` under `key`, and says why when it does not. Nothing is kept of a folder that holds what does not belong
   * to the package. */
  readonly put: (key: string, from: string, belongs: (path: string) => boolean) => string | null
  /** Removes the entry `key`: Lake did not take it for the build of these sources. */
  readonly drop: (key: string) => void
}

/** The store in `dir`, which {@link storeFolder} made, or `null`: while a run without a wall is at work, whose code can write here, or when there can be no folder for the entries. */
export function buildStore(dir: string, bound = BOUND): BuildStore | null {
  const kept = settleKeptLibrary(dir)
  if ("problem" in kept) return null
  const entries = join(dir, ENTRIES)
  // The folder that `storeFolder` made went with what a stopped run left, if there was a mark: without a new one this run keeps nothing.
  try {
    mkdirSync(entries, { mode: 0o700 })
  } catch (error) {
    if (!isFault(error)) throw error
    if (codeOf(error) !== "EEXIST") return null
  }
  const at = (key: string): string => {
    if (!isKey(key)) throw new Error(`${key} is no key`)
    return join(entries, key)
  }
  return {
    drop: (key) => dropped(at(key)),
    take(key, to, belongs) {
      const entry = at(key)
      try {
        const listed = readList(entry, key)
        const paths = walk(join(entry, FILES))
        if (!paths.every(belongs)) throw new Unfit("it holds a file of no module of the package")
        // What is compared is what was copied, so nothing can change in between.
        if (listText(copyListed(join(entry, FILES), to, paths)) !== listText(listed)) throw new Unfit("its files are not those of its list")
        // Asked once all is copied: such a run that came in between could change the entry with its list.
        if (kept.disturbed() !== null) {
          removed(to)
          return false
        }
        const now = new Date()
        utimesSync(join(entry, LIST), now, now)
        return true
      } catch (error) {
        removed(to)
        if (!isFault(error)) throw error
        // Not there, or another run is removing it.
        if (codeOf(error) !== "ENOENT") dropped(entry)
        return false
      }
    },
    put(key, from, belongs) {
      const entry = at(key)
      const made = join(entries, `new-${process.pid}-${randomBytes(8).toString("hex")}`)
      try {
        const paths = walk(from)
        const other = paths.find((path) => !belongs(path))
        if (other !== undefined) return `${other} is a file of no module of the package`
        // Not with the folders above it: a run without a wall took them away, and `storeFolder` makes them.
        mkdirSync(made, { mode: 0o700 })
        const files = copyListed(from, join(made, FILES), paths)
        const size = files.reduce((sum, f) => sum + f.size, 0)
        if (size > bound) return `it is larger than the ${Math.round(bound / 2 ** 20)} MiB that all builds may take`
        makeRoom(entries, bound - size, lstatSync(made).mtimeMs)
        writeFileSync(join(made, LIST), `${JSON.stringify({ form: FORM, key, files })}\n`, "utf8")
        // The code of a run without a wall could change what was built here too, wherever it lies.
        if (kept.disturbed() !== null) return "a run with --trust-proof-build, or one that cleans up after it, came in"
        renameSync(made, entry)
        return null
      } catch (error) {
        if (!isFault(error)) throw error
        // Another run was first, whose entry is the same build.
        if (["EEXIST", "ENOTEMPTY"].includes(codeOf(error)) && exists(entry)) return null
        return error instanceof Error ? error.message : String(error)
      } finally {
        dropped(made)
      }
    },
  }
}

/** Removes the entries used longest ago until the others take no more than `bound`, and what an ended run left half made. `now` is the time of the
 * folder that this run has just made: the clock of a process can be days from that of the files (T-P6-676). */
function makeRoom(entries: string, bound: number, now: number): void {
  const kept: { readonly path: string; readonly used: number; readonly size: number }[] = []
  for (const name of readdirSync(entries)) {
    const path = join(entries, name)
    try {
      if (isKey(name)) kept.push({ path, used: lstatSync(join(path, LIST)).mtimeMs, size: readList(path, name).reduce((sum, f) => sum + f.size, 0) })
      // Nobody copies one build for a day.
      else if (now - lstatSync(path).mtimeMs > 86_400_000) dropped(path)
    } catch (error) {
      if (!isFault(error)) throw error
      dropped(path)
    }
  }
  let size = kept.reduce((sum, e) => sum + e.size, 0)
  for (const each of kept.sort((a, b) => a.used - b.used)) {
    if (size <= bound) return
    dropped(each.path)
    size -= each.size
  }
}

/** The folder of the store, made when it is not there, or `null` when there can be none: `.cache/ts-lean/builds` in the home folder
 * that the system names for the user. No variable moves it: a project can set those. */
export function storeFolder({ homedir: home, uid: own } = userInfo()): string | null {
  // Where the system numbers no users there is no wall either.
  if (own < 0 || home === "") return null
  let dir = home
  try {
    for (const name of [".cache", "ts-lean", "builds", ".lake", "build"]) {
      dir = join(dir, name)
      try {
        mkdirSync(dir, { mode: 0o700 })
      } catch (error) {
        if (codeOf(error) !== "EEXIST") throw error
      }
      const info = lstatSync(dir)
      // A folder of the user where nobody else can write, and no link.
      if (!info.isDirectory() || info.uid !== own || (info.mode & 0o022) !== 0) return null
    }
  } catch (error) {
    if (!isFault(error)) throw error
    return null
  }
  return dirname(dirname(dir))
}

/** The folder that a run takes builds from and puts them in, or `null`: a variable can do without the store. What marks the store for code
 * that can write there does not ask this. */
export const usedStore = (folder: () => string | null, env: Readonly<Record<string, string | undefined>> = process.env): string | null => (env.TSL_BUILD_STORE === "off" ? null : folder())

/** Marks the store before code of others is built without a wall, and empties it at the end ({@link giveUpKeptLibrary}). Where there is
 * none now, the code can still make one that a later run would believe: that is emptied too. */
export function giveUpStore(folder: () => string | null): ReturnType<typeof giveUpKeptLibrary> {
  const dir = folder()
  return dir === null ? () => emptyKeptLibrary(folder()) : giveUpKeptLibrary(dir, { unread: true })
}
