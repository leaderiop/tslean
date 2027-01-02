import { readFileSync, realpathSync, statSync } from "node:fs"
import { basename, dirname, isAbsolute, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { entryFor } from "./adapters/node-resolve.ts"

/**
 * Which file does Node load when a file imports something (T-P6-546)?
 *
 * This is the resolution algorithm of Node's documentation ("Resolution Algorithm Specification" in esm.md, and "All together" in
 * modules.md), and no call into the Node that runs ts-lean. Such a call would depend on that Node: the `resolve` of `require` takes
 * `conditions` on 22.22 and 26 without saying so in its documentation, and 22.12, the oldest that ts-lean runs on, ignores them and
 * answers for `require`; the one of `import.meta` ignores the file that imports unless Node has a flag. A call also goes through the
 * hooks that somebody registered. Here files are read, and nothing of the project runs.
 *
 * The algorithm of 22.12, 22.22 and 26 was compared. One rule that chooses a file has changed: names that begin with `#/`. The
 * test compares each form with the Node that runs it; 22.12 itself was read and not run.
 *
 * The answer is for a Node that is started without options for this: `--conditions` is answered in `otherwise`; `--preserve-symlinks`,
 * `--import` and other hooks, `--experimental-package-map`, `NODE_PATH` and the folders in the user's home that `require` searches are not looked at.
 */

export type ImportKind = "import" | "require"

export type NodeFile =
  /** The real path. A `query` (`?x`, `#x`) makes it another module than the same file without one. */
  | { readonly is: "file"; readonly path: string; readonly query: string; readonly note?: string }
  /** Node finds no file. `wanted` is the path that it looked for, where there is one. */
  | { readonly is: "none"; readonly wanted?: string }
  /** A module of Node itself. */
  | { readonly is: "builtin" }
  | { readonly is: "unknown"; readonly why: string }

export interface NodeAnswer {
  readonly answer: NodeFile
  /** What it is when Node is started with `--conditions`, for each condition that the package files name. */
  readonly otherwise: ReadonlyArray<{ readonly conditions: ReadonlyArray<string>; readonly answer: NodeFile }>
}

/** The file that Node loads for the import of `text` in the file `importer`. */
export type FileOfNode = (importer: string, text: string, how: ImportKind) => NodeAnswer

/** The modules of Node that need no `node:`, on 22.22.0. 26 lacks the six in `REMOVED`; newer modules all need `node:`. */
const BUILTINS: ReadonlySet<string> = new Set(
  `_http_agent _http_client _http_common _http_incoming _http_outgoing _http_server _tls_common _tls_wrap assert assert/strict async_hooks buffer
   child_process cluster console constants crypto dgram diagnostics_channel dns dns/promises domain events fs fs/promises http http2 https inspector
   inspector/promises module net os path path/posix path/win32 perf_hooks process punycode querystring readline readline/promises repl stream
   stream/consumers stream/promises stream/web string_decoder sys timers timers/promises tls trace_events tty url util util/types v8 vm wasi
   worker_threads zlib`.split(/\s+/),
)
const REMOVED: ReadonlySet<string> = new Set("_stream_duplex _stream_passthrough _stream_readable _stream_transform _stream_wrap _stream_writable".split(" "))

const DEFAULT_CONDITIONS: ReadonlyArray<string> = ["node", "module-sync", "node-addons", "default"]
/** `types` is for a type checker: nobody gives it to Node. */
const forTypes = (condition: string): boolean => condition === "types" || condition.startsWith("types@")

/** A part of a target that leaves its folder, or `node_modules`; also with the letters as `%6e`. */
const leavesPackage = (path: string): boolean =>
  path.split(/[\\/]/).some((part) => {
    const plain = part.replace(/%([\da-f]{2})/gi, (_, code: string) => String.fromCharCode(Number.parseInt(code, 16))).toLowerCase()
    return plain === "." || plain === ".." || plain === "node_modules"
  })

const NONE: NodeFile = { is: "none" }

const urlOf = (text: string, base?: string): URL | undefined => {
  try {
    return new URL(text, base)
  } catch {
    return undefined
  }
}

/** What a target of `exports` or `imports` gives: a file; nothing for these conditions (`undefined`); `null`, which forbids it;
 * or a target that Node does not take, after which a list goes on. */
type Found = NodeFile | undefined | null | "invalid"

type Manifest = Readonly<Record<string, unknown>>

const isRecord = (value: unknown): value is Manifest => typeof value === "object" && value !== null && !Array.isArray(value)

/** `exports` of another type than these is as if it were not there. */
const hasExports = ({ exports }: Manifest): boolean => typeof exports === "string" || (typeof exports === "object" && exports !== null)

/** How often the disk was asked about a path, and how many texts of packages were read as words: a test holds the numbers, for a clock shows repeated work only by chance. */
export const WORK = { paths: 0, texts: 0 }

/** What the disk says of a path. Each is asked once, so one of these is for as long as the files do not change: the time of one extraction. */
export class Disk {
  readonly #kinds = new Map<string, "file" | "folder" | undefined>()
  readonly #real = new Map<string, string>()

  #kindOf(path: string): "file" | "folder" | undefined {
    if (!this.#kinds.has(path)) {
      WORK.paths++
      const found = statSync(path, { throwIfNoEntry: false })
      this.#kinds.set(path, found?.isFile() === true ? "file" : found?.isDirectory() === true ? "folder" : undefined)
    }
    return this.#kinds.get(path)
  }
  isFile(path: string): boolean {
    return this.#kindOf(path) === "file"
  }
  isFolder(path: string): boolean {
    return this.#kindOf(path) === "folder"
  }
  /** The path behind every link. It throws where there is nothing. */
  real(path: string): string {
    const known = this.#real.get(path)
    if (known !== undefined) return known
    WORK.paths++
    const found = realpathSync(path)
    this.#real.set(path, found)
    return found
  }
}

/** With one memory for the files that were read, for as long as they do not change. */
export function filesOfNode(disk: Disk = new Disk()): FileOfNode {
  const isFile = (path: string): boolean => disk.isFile(path)
  const isFolder = (path: string): boolean => disk.isFolder(path)
  const manifests = new Map<string, Manifest | "unreadable" | undefined>()
  /** The package.json in `folder`. */
  const manifestIn = (folder: string): Manifest | "unreadable" | undefined => {
    if (!manifests.has(folder)) {
      const path = join(folder, "package.json")
      let value: Manifest | "unreadable" | undefined
      if (isFile(path)) {
        try {
          const parsed = JSON.parse(readFileSync(path, "utf8")) as unknown
          value = isRecord(parsed) ? parsed : "unreadable"
        } catch {
          value = "unreadable"
        }
      }
      manifests.set(folder, value)
    }
    return manifests.get(folder)
  }
  const fileAt = (path: string, query = ""): NodeFile => (isFile(path) ? { is: "file", path: disk.real(path), query } : { is: "none", wanted: path })

  const atUrl = (url: URL, how: ImportKind): NodeFile => {
    if (url.protocol === "node:") return { is: "builtin" }
    if (url.protocol !== "file:") return { is: "unknown", why: `it is no file but an address (${url.protocol})` }
    if (/%2f|%5c/i.test(url.pathname) || url.host !== "") return NONE
    let path: string
    try {
      path = fileURLToPath(url)
    } catch {
      return NONE
    }
    return fileAt(path, how === "import" ? url.search + url.hash : "")
  }

  /** The folder of the package that `folder` belongs to. */
  const scopeOf = (folder: string): string | undefined => {
    for (let at = folder; basename(at) !== "node_modules"; at = dirname(at)) {
      if (manifestIn(at) !== undefined) return at
      if (dirname(at) === at) return undefined
    }
    return undefined
  }

  /** `from`: the real path of a file that imports. Only its folder matters. */
  const answerOf = (from: string, text: string, how: ImportKind): NodeAnswer => {
    const otherwise: Array<{ conditions: ReadonlyArray<string>; answer: NodeFile }> = []
    const held = new Set([...DEFAULT_CONDITIONS, how])
    const unreadable = (folder: string): NodeFile => ({ is: "unknown", why: `${join(folder, "package.json")} cannot be read` })

    /** One text of `exports` or `imports`. `star` is what the pattern stands for, `undefined` without a pattern. */
    const namedTarget = (folder: string, place: string, star: string | undefined, internal: boolean, given: ReadonlyArray<string>): Found => {
      const filled = (into: string): string => (star === undefined ? into : into.split("*").join(star))
      if (!place.startsWith("./")) {
        if (!internal || place.startsWith("/") || place.startsWith("../") || urlOf(place) !== undefined) return "invalid"
        // From here on Node looks as for an `import`, also for a `require`.
        const found = ofPackage(filled(place), folder, given, "import")
        // `require("#fs")` with `"#fs": "fs"` is an error in Node, and the `import` is not.
        return found.is === "builtin" && how === "require" ? NONE : found
      }
      if (leavesPackage(place.slice(2))) return "invalid"
      if (star !== undefined && leavesPackage(star)) return NONE
      const base = pathToFileURL(`${folder}/package.json`) as URL
      const url = urlOf(place, base.href)
      if (url === undefined || !url.pathname.startsWith(new URL(".", base).pathname)) return "invalid"
      const whole = urlOf(filled(url.href))
      return whole === undefined ? NONE : atUrl(whole, how)
    }

    /** `given`: the conditions that Node has to be started with to come here. */
    const ofTarget = (folder: string, target: unknown, star: string | undefined, internal: boolean, given: ReadonlyArray<string>): Found => {
      if (typeof target === "string") return namedTarget(folder, target, star, internal, given)
      if (target === null) return null
      if (Array.isArray(target)) {
        let last: Found = target.length === 0 ? null : undefined
        for (const item of target as ReadonlyArray<unknown>) {
          const found = ofTarget(folder, item, star, internal, given)
          if (found !== undefined && found !== null && found !== "invalid") return found
          if (found !== undefined) last = found
        }
        return last
      }
      if (!isRecord(target)) return "invalid"
      if (Object.keys(target).some((key) => /^(0|[1-9]\d*)$/.test(key))) return NONE
      for (const [condition, inner] of Object.entries(target)) {
        if (held.has(condition) || given.includes(condition)) {
          const found = ofTarget(folder, inner, star, internal, given)
          if (found !== undefined) return found
        } else if (!forTypes(condition)) {
          const conditions = [...given, condition]
          const found = ofTarget(folder, inner, star, internal, conditions)
          if (found !== undefined) otherwise.push({ conditions, answer: fileOf(found) })
        }
      }
      return undefined
    }

    const ofEntries = (folder: string, entries: Manifest, name: string, internal: boolean, given: ReadonlyArray<string>): NodeFile => {
      // A name that ends in `/` is none for `imports`; in `exports` only a pattern can give it.
      const open = !name.endsWith("/") ? entries : internal ? {} : Object.fromEntries(Object.entries(entries).filter(([key]) => key.includes("*")))
      const entry = entryFor(open as Record<string, unknown>, name)
      return entry === undefined ? NONE : fileOf(ofTarget(folder, entry.target, entry.star === "" ? undefined : entry.star, internal, given))
    }

    const ofExports = (folder: string, exports: unknown, subpath: string, given: ReadonlyArray<string>): NodeFile => {
      const keys = isRecord(exports) ? Object.keys(exports) : []
      const paths = keys.filter((key) => key.startsWith("."))
      if (paths.length > 0 && paths.length < keys.length) return NONE
      return ofEntries(folder, isRecord(exports) && paths.length > 0 ? exports : { ".": exports }, subpath, false, given)
    }

    /** `require` tries endings, and what a folder names as its own. */
    const required = (path: string): NodeFile => {
      const withEnding = (at: string): string | undefined => ["", ".js", ".json", ".node"].map((ending) => at + ending).find(isFile)
      const inFolder = (at: string): string | undefined => ["index.js", "index.json", "index.node"].map((name) => join(at, name)).find(isFile)
      const plain = /(^|\/)\.{0,2}$/.test(path) ? undefined : withEnding(resolve(path))
      if (plain !== undefined) return fileAt(plain)
      if (!isFolder(path)) return { is: "none", wanted: resolve(path) }
      const manifest = manifestIn(resolve(path))
      if (manifest === "unreadable") return unreadable(resolve(path))
      const main = typeof manifest?.main === "string" && manifest.main !== "" ? resolve(path, manifest.main) : undefined
      const found = (main === undefined ? undefined : (withEnding(main) ?? inFolder(main))) ?? inFolder(resolve(path))
      return found === undefined ? { is: "none", wanted: main ?? resolve(path) } : fileAt(found)
    }

    /** The main file of a package without `exports`, for `import`. */
    const mainFile = (folder: string, manifest: Manifest | undefined): NodeFile => {
      const main = typeof manifest?.main === "string" ? manifest.main : undefined
      const places = [
        ...(main === undefined ? [] : ["", ".js", ".json", ".node", "/index.js", "/index.json", "/index.node"].map((ending) => resolve(folder, main + ending))),
        ...["index.js", "index.json", "index.node"].map((name) => join(folder, name)),
      ]
      const found = places.find(isFile)
      return found === undefined ? { is: "none", wanted: places[0]! } : fileAt(found)
    }

    /** `name` is imported by a file of `folder`, or by its package.json. */
    const ofPackage = (name: string, folder: string, given: ReadonlyArray<string>, search: ImportKind = how): NodeFile => {
      if (BUILTINS.has(name)) return { is: "builtin" }
      if (REMOVED.has(name)) return { is: "unknown", why: "some versions of Node have a module of that name, and others have none" }
      const [, packageName, rest] = /^((?:@[^/\\%]+\/)?[^./\\%@][^/\\%]*)(\/.*)?$/s.exec(name) ?? []
      if (packageName === undefined) return NONE
      const subpath = `.${rest ?? ""}`
      const own = scopeOf(folder)
      const ownManifest = own === undefined ? undefined : manifestIn(own)
      if (own !== undefined && ownManifest === "unreadable") return unreadable(own)
      if (own !== undefined && ownManifest !== undefined && ownManifest !== "unreadable" && ownManifest.name === packageName && hasExports(ownManifest)) {
        return ofExports(own, ownManifest.exports, subpath, given)
      }
      let missing: NodeFile = NONE
      for (let at = folder, below = ""; at !== below; below = at, at = dirname(at)) {
        const place = join(at, "node_modules", packageName)
        // `require` does not look for a folder node_modules in one of that name.
        if (search === "require" && basename(at) === "node_modules") continue
        if (!isFolder(place)) {
          // `require` takes a file of that name too, also with one of its endings.
          const file = search === "require" ? required(`${place}${rest ?? ""}`) : NONE
          if (file.is !== "none") return file
          continue
        }
        const manifest = manifestIn(place)
        if (manifest === "unreadable") return unreadable(place)
        if (manifest !== undefined && hasExports(manifest)) return ofExports(place, manifest.exports, subpath, given)
        if (search === "import") return rest === undefined ? mainFile(place, manifest) : atUrl(new URL(subpath, pathToFileURL(`${place}/package.json`).href), how)
        const found = required(`${place}${rest ?? ""}`)
        if (found.is !== "none") return found
        if (missing.is === "none" && missing.wanted === undefined) missing = found
      }
      return missing
    }

    const folder = dirname(from)
    const relative = /^\.{0,2}\//.test(text) || text === "." || text === ".."
    const choose = (): NodeFile => {
      if (relative && how === "require") return required(isAbsolute(text) ? text : `${folder}/${text}`)
      if (relative) {
        const url = urlOf(text, pathToFileURL(from).href)
        return url === undefined ? NONE : atUrl(url, how)
      }
      if (text.startsWith("#")) {
        const scope = scopeOf(folder)
        const manifest = scope === undefined ? undefined : manifestIn(scope)
        if (scope === undefined || manifest === undefined || text === "#") return NONE
        if (manifest === "unreadable") return unreadable(scope)
        if (!isRecord(manifest.imports)) return NONE
        const found = ofEntries(scope, manifest.imports, text, true, [])
        return text.startsWith("#/") && found.is === "file" ? { ...found, note: "Node knows names that begin with #/ since 24.14 and 25.4, and finds no file before" } : found
      }
      if (text.startsWith("node:")) return { is: "builtin" }
      const url = how === "import" ? urlOf(text) : undefined
      return url === undefined ? ofPackage(text, folder, []) : atUrl(url, how)
    }
    const answer = choose()
    return { answer, otherwise }
  }

  return (importer, text, how) => {
    let from: string
    try {
      from = disk.real(importer)
    } catch {
      return { answer: { is: "unknown", why: "the file that imports is not on the disk" }, otherwise: [] }
    }
    return answerOf(from, text, how)
  }
}

const fileOf = (found: Found): NodeFile => (found === undefined || found === null || found === "invalid" ? NONE : found)

/** One question. For more than one about files that stay as they are, `filesOfNode()` remembers what it read. */
export const nodeFile: FileOfNode = (importer, text, how) => filesOfNode()(importer, text, how)
