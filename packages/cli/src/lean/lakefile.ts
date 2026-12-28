import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, resolve } from "node:path"

/** The one `lakefile.toml` reader (T-PIPE-02, D-07 Decision 1) and the
 * workspace half of the Lean audit: which keys the audited packages may not
 * set, and which packages (the audited one and, recursively, every package it
 * requires) the audit then reads. Everything here is lexical: no Lake runs. */

/** Does `path` exist? (Not `existsSync`: the workspace's Node stubs do not declare it.) */
export const exists = (path: string): boolean => statSync(path, { throwIfNoEntry: false }) !== undefined

/** `to` relative to `from` (both absolute), `/`-separated; `""` when equal. */
export function relativePath(from: string, to: string): string {
  const a = from.split("\\").join("/").split("/").filter((x) => x !== "")
  const b = to.split("\\").join("/").split("/").filter((x) => x !== "")
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1
  return [...a.slice(i).map(() => ".."), ...b.slice(i)].join("/")
}

/** Lakefile keys refused anywhere in `lakefile.toml` (package, library or
 * executable level, as a table, a dotted or quoted key, an inline table),
 * with why. Checked against Lake v4.34.0's configuration fields
 * (`Lake/Config/{Package,Lean,LeanLib}Config.lean`). */
export const FORBIDDEN_LAKEFILE_KEYS: ReadonlyMap<string, string> = new Map<string, string>([
  ...["leanOptions", "moreLeanArgs", "weakLeanArgs", "moreServerOptions", "moreServerArgs", "moreGlobalServerArgs"].map((k): [string, string] => [k, "options and arguments would apply outside the sources this audit reads"]),
  ...["plugins", "dynlibs", "loadDynlibs", "precompileModules"].map((k): [string, string] => [k, "native code would be loaded into Lean while the libraries are elaborated"]),
  ...["extraDepTargets", "needs"].map((k): [string, string] => [k, "other build targets would run before the libraries are built"]),
  ["bootstrap", "the package would be built as Lean itself (bootstrap mode)"],
  ...["roots", "globs"].map((k): [string, string] => [k, "a library would build modules other than its root module and the modules it imports, which is what the kernel audit imports"]),
])

interface KeyPath {
  readonly parts: readonly string[]
  readonly header: "array" | "table" | null
}

/** `k`: `nl`, `value`, `word` (with `v`), or one of `[ ] { } = , .`. */
interface Token {
  readonly k: string
  readonly v?: string
}

/** The key paths of a TOML document (table headers `[a.b]` / `[[a.b]]`,
 * dotted keys `a.b = …`, keys of inline tables), each segment decoded as Lake
 * decodes it (basic strings: `\b \t \n \f \r \" \\ \uXXXX \UXXXXXXXX`;
 * literal strings verbatim). Lexical and conservative: a word or quoted word
 * followed by `=` is a key wherever it appears, so no key Lake reads is
 * missed. */
export function tomlKeyPaths(text: string): KeyPath[] {
  const tokens: Token[] = []
  const decodeBasic = (raw: string): string =>
    raw.replace(/\\(?:u([0-9a-fA-F]{4})|U([0-9a-fA-F]{8})|([\s\S]))/g, (_: string, u4: string | undefined, u8: string | undefined, c: string) => {
      if (u4 !== undefined || u8 !== undefined) return String.fromCodePoint(Number.parseInt((u4 ?? u8)!, 16))
      return ({ b: "\b", t: "\t", n: "\n", f: "\f", r: "\r", '"': '"', "\\": "\\" } as Readonly<Record<string, string>>)[c] ?? c
    })
  let i = 0
  while (i < text.length) {
    const c = text[i]!
    if (c === "\n") {
      tokens.push({ k: "nl" })
      i += 1
    } else if (c === " " || c === "\t" || c === "\r") {
      i += 1
    } else if (c === "#") {
      const end = text.indexOf("\n", i)
      i = end === -1 ? text.length : end
    } else if (text.startsWith('"""', i) || text.startsWith("'''", i)) {
      // A multi-line string is a value, never a key.
      const quote = text.slice(i, i + 3)
      let at = i + 3
      while (at < text.length && !text.startsWith(quote, at)) at += quote === '"""' && text[at] === "\\" ? 2 : 1
      while (text[at + 3] === quote[0]) at += 1 // up to two quotes may end the content
      tokens.push({ k: "value" })
      i = Math.min(at + 3, text.length)
    } else if (c === '"') {
      let at = i + 1
      while (at < text.length && text[at] !== '"' && text[at] !== "\n") at += text[at] === "\\" ? 2 : 1
      tokens.push({ k: "word", v: decodeBasic(text.slice(i + 1, at)) })
      i = at + 1
    } else if (c === "'") {
      let at = i + 1
      while (at < text.length && text[at] !== "'" && text[at] !== "\n") at += 1
      tokens.push({ k: "word", v: text.slice(i + 1, at) })
      i = at + 1
    } else if ("[]{}=,.".includes(c)) {
      tokens.push({ k: c })
      i += 1
    } else {
      const word = /[^\s[\]{}=,."'#]+/y
      word.lastIndex = i
      const m = word.exec(text)
      tokens.push({ k: "word", v: m![0] })
      i += m![0].length
    }
  }
  const pathAt = (from: number): { readonly parts: string[]; readonly next: number } => {
    const parts: string[] = []
    let j = from
    while (tokens[j]?.k === "word") {
      parts.push(tokens[j]!.v!)
      if (tokens[j + 1]?.k !== ".") {
        j += 1
        break
      }
      j += 2
    }
    return { parts, next: j }
  }
  const paths: KeyPath[] = []
  for (let j = 0; j < tokens.length; j++) {
    if ((j === 0 || tokens[j - 1]!.k === "nl") && tokens[j]!.k === "[") {
      const array = tokens[j + 1]?.k === "["
      paths.push({ parts: pathAt(array ? j + 2 : j + 1).parts, header: array ? "array" : "table" })
      continue
    }
    if (tokens[j]!.k === "word" && (j === 0 || tokens[j - 1]!.k !== ".")) {
      const { parts, next } = pathAt(j)
      if (tokens[next]?.k === "=") paths.push({ parts, header: null })
    }
  }
  return paths
}

/** The `[[require]]` tables of a lakefile: `{ name, path }` (the values as
 * plain basic strings; anything else is not located and is refused). */
export function requireTables(text: string): { readonly name: string | null; readonly path: string | null }[] {
  return text.split(/^\s*\[\[\s*require\s*\]\]\s*(?:#.*)?$/m).slice(1).map((block) => {
    const body = block.split(/^\s*\[/m)[0] ?? ""
    const value = (key: string): string | null => new RegExp(`^\\s*${key}\\s*=\\s*"([^"\\\\]*)"\\s*(?:#.*)?$`, "m").exec(body)?.[1] ?? null
    return { name: value("name"), path: value("path") }
  })
}

export interface Lakefile {
  /** The top-level package name (the text before the first `[`). */
  readonly name: string | null
  /** Every `[[lean_lib]]` with a name; `srcDir` defaults to `"."`. */
  readonly libraries: readonly { readonly name: string; readonly srcDir: string }[]
  /** Every `srcDir = "…"` in the file, in any table, plus `"."`; sorted. */
  readonly srcDirs: readonly string[]
  readonly requires: readonly { readonly name: string | null; readonly path: string | null }[]
  /** The `FORBIDDEN_LAKEFILE_KEYS` hits, each key once, and a `require` that is not a `[[require]]` table. */
  readonly forbiddenKeys: readonly { readonly key: string; readonly path: string; readonly why: string }[]
}

const NAME_LINE = /^\s*name\s*=\s*"([^"]+)"\s*(?:#.*)?$/m
const SRC_DIR_LINE = /^\s*srcDir\s*=\s*"([^"]+)"\s*(?:#.*)?$/m

/** Why a `require` that is not an array-of-tables is refused. */
export const REQUIRE_TABLE_ONLY = "write dependencies as [[require]] tables, which this audit follows"

/** The one `lakefile.toml` reader. Throws, with the file system's message for
 * a missing file (`ENOENT: no such file or directory, open 'lakefile.toml'`),
 * when `dir` has no lakefile. */
export function readLakefile(dir: string): Lakefile {
  let text: string
  try {
    text = readFileSync(join(dir, "lakefile.toml"), "utf8")
  } catch (error) {
    if ((error as { readonly code?: string }).code === "ENOENT") throw new Error("ENOENT: no such file or directory, open 'lakefile.toml'")
    throw error
  }
  const libraries: { name: string; srcDir: string }[] = []
  for (const block of text.split(/^\s*\[\[\s*lean_lib\s*\]\]\s*(?:#.*)?$/m).slice(1)) {
    const body = block.split(/^\s*\[/m)[0] ?? ""
    const name = NAME_LINE.exec(body)?.[1]
    if (name !== undefined) libraries.push({ name, srcDir: SRC_DIR_LINE.exec(body)?.[1] ?? "." })
  }
  const srcDirs = new Set([".", ...[...text.matchAll(/^\s*srcDir\s*=\s*"([^"]+)"\s*(?:#.*)?$/gm)].map((m) => m[1]!)])
  const forbiddenKeys: { key: string; path: string; why: string }[] = []
  const refused = new Set<string>()
  for (const { parts, header } of tomlKeyPaths(text)) {
    if (parts[0] === "require" && !(header === "array" && parts.length === 1)) {
      forbiddenKeys.push({ key: "require", path: parts.join("."), why: REQUIRE_TABLE_ONLY })
      continue
    }
    for (const part of parts) {
      const why = FORBIDDEN_LAKEFILE_KEYS.get(part)
      if (why === undefined || refused.has(part)) continue
      refused.add(part)
      forbiddenKeys.push({ key: part, path: parts.join("."), why })
    }
  }
  return {
    name: NAME_LINE.exec(text.split(/^\s*\[/m)[0] ?? "")?.[1] ?? null,
    libraries,
    srcDirs: [...srcDirs].sort(),
    requires: requireTables(text),
    forbiddenKeys,
  }
}

/** What of the `lakefile.toml` of `dir` decides where a source is and is not read by {@link readLakefile} as Lake reads it, or `null`:
 * who copies the sources would copy another file than the one that Lake builds (T-P6-515). {@link tomlKeyPaths} sees every key, in
 * whatever way it is written; so each of these keys must be one that was read. */
export function unreadPlace(dir: string): string | null {
  const text = readFileSync(join(dir, "lakefile.toml"), "utf8")
  if (/"""|'''/.test(text)) return "a text over several lines"
  const { libraries, requires } = readLakefile(dir)
  const written = (key: string): number => [...text.matchAll(new RegExp(`^\\s*${key}\\s*=\\s*"[^"\\\\]+"\\s*(?:#.*)?$`, "gm"))].length
  const paths = tomlKeyPaths(text)
  let table = ""
  const seen = { lean_lib: 0, srcDir: 0 }
  const required: { name: number; path: number } = { name: 0, path: 0 }
  for (const { parts, header } of paths) {
    const key = parts.join(".")
    if (header !== null) table = key
    if (parts[0] === "lean_lib") {
      if (header !== "array" || parts.length > 1) return key
      seen.lean_lib += 1
    }
    if (header !== null) continue
    // Lake puts the `srcDir` of a package before that of each library, and takes what it fetched from another folder.
    if (table === "" && (key === "srcDir" || key === "packagesDir")) return `${key} of the package`
    if (parts.at(-1) === "srcDir") seen.srcDir += 1
    if (table === "require") {
      if (parts[0] === "source" || parts.at(-1) === "subDir") return `${key} of a [[require]]`
      if (key === "name" || key === "path") required[key] += 1
    }
  }
  if (seen.lean_lib !== libraries.length) return "the name of a [[lean_lib]]"
  if (seen.srcDir !== written("srcDir")) return "a srcDir"
  if (required.name !== requires.filter((r) => r.name !== null).length) return "the name of a [[require]]"
  if (required.path !== requires.filter((r) => r.path !== null).length) return "the path of a [[require]]"
  return null
}

/** A finding about the workspace's packages (the lakefiles), or about a
 * module whose source cannot be found. `file` is relative to the workspace;
 * its text is `${file}: ${detail}`, except `module-source-missing`, whose
 * `detail` is the whole text. */
export interface WorkspaceFinding {
  readonly kind: "lakefile-key" | "lakefile-lean" | "lakefile-missing" | "unlocatable-dependency" | "module-source-missing"
  readonly file: string
  readonly detail: string
}

/** The lakefile of the package at `dir`, `null` when it has none, and what the audit refuses in it. `where` names a file of the package. */
export function packageLakefile(dir: string, where: (file: string) => string): { readonly findings: readonly WorkspaceFinding[]; readonly lakefile: Lakefile | null } {
  const findings: WorkspaceFinding[] = []
  if (exists(join(dir, "lakefile.lean"))) {
    findings.push({ kind: "lakefile-lean", file: where("lakefile.lean"), detail: "a Lean lakefile runs arbitrary code at configuration time; the audited packages use lakefile.toml only" })
  }
  if (!exists(join(dir, "lakefile.toml"))) {
    findings.push({ kind: "lakefile-missing", file: where("lakefile.toml"), detail: "missing; the audited packages are configured by lakefile.toml" })
    return { findings, lakefile: null }
  }
  const lakefile = readLakefile(dir)
  for (const { key, path: keyPath, why } of lakefile.forbiddenKeys) {
    findings.push({
      kind: "lakefile-key",
      file: where("lakefile.toml"),
      detail: key === "require" && why === REQUIRE_TABLE_ONLY
        ? `require is not allowed as ${JSON.stringify(keyPath)} (${why})`
        : `${key} is not allowed (${why}; key ${JSON.stringify(keyPath)})`,
    })
  }
  return { findings, lakefile }
}

/** Check the lakefile of the package at `dir` (relative to `workspace`) and,
 * recursively, of every package it requires; return the findings and every
 * package directory (relative to `workspace`; the audited package first). A
 * dependency is allowed only as a `[[require]]` table whose package is found
 * (its `path`, else `.lake/packages/<name>`), is configured by a
 * `lakefile.toml` (a `lakefile.lean` runs arbitrary code at configuration
 * time) and passes this same check: its modules are then audited, replayed
 * and scanned like the package's own. */
export function auditPackages(workspace: string): { readonly findings: readonly WorkspaceFinding[]; readonly packages: readonly string[] } {
  const base = resolve(workspace)
  const findings: WorkspaceFinding[] = []
  const seen = new Map<string, string>()
  const visit = (dir: string): void => {
    const real = resolve(dir)
    if (seen.has(real)) return
    seen.set(real, relativePath(base, real) || ".")
    const where = (file: string): string => relativePath(base, join(real, file)) || file
    const { findings: own, lakefile } = packageLakefile(real, where)
    for (const each of own) findings.push(each)
    if (lakefile === null) return
    for (const { name, path: depPath } of lakefile.requires) {
      const candidate = depPath !== null ? resolve(real, depPath) : name !== null ? join(real, ".lake", "packages", name) : null
      if (candidate === null || !exists(candidate)) {
        findings.push({ kind: "unlocatable-dependency", file: where("lakefile.toml"), detail: `the dependency ${name ?? "(unnamed)"} cannot be located (a plain \`path\`, or \`.lake/packages/<name>\`), so it cannot be audited` })
        continue
      }
      visit(candidate)
    }
  }
  visit(base)
  return { findings, packages: [...seen.values()] }
}
