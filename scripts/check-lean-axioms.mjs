/* The Lean merge gate (DoD row "no axiom, sorry, admit, native_decide"):
 * `node scripts/check-lean-axioms.mjs <LeanLibrary>`, run in the root of the
 * Lake package that declares the library, after the library is built.
 *
 * Soundness rests on the ENVIRONMENT, not on the text (T-P2-45): the built
 * library is imported without running any of its code, every declaration
 * outside the Lean toolchain is replayed through the kernel into an
 * environment holding only the toolchain, its axioms are collected
 * transitively, and compiler overrides / elaboration-time user code are
 * refused (`packages/cli/src/kernel-audit.ts`, shared with `ts-lean verify`).
 * A declaration that reached the `.olean` without the kernel checking it
 * (`set_option debug.skipKernelTC true`, `addDecl` from a `run_cmd`, an
 * edited `.olean`) is caught by the replay whatever its source looks like.
 *
 * Constants are read from each module's own `.olean` data, not only from the
 * merged environment, so a module that re-declares a toolchain constant (the
 * import accepts a theorem over an axiom of the same statement and calls it
 * the toolchain's) is refused rather than trusted.
 *
 * The source scan is the second line: it names the file and line, and it
 * refuses the mechanisms that get around the kernel or run user code while the
 * library is elaborated, even when their effect happens to be invisible in the
 * environment. It reads the library's files and the source of every module
 * outside the toolchain the library imports, lexed the way Lean lexes them
 * (`lexLean`: interpolated-string bodies are code; a literal whose extent
 * depends on the grammar is scanned under both readings). Principled
 * allowlist: an audited library may declare syntax
 * (`syntax`, `macro`, `macro_rules`, `notation`: they only rewrite syntax, and
 * what they expand to is elaborated, kernel-checked and replayed); it may not
 * run meta code (`elab`, `elab_rules`, `run_cmd`, `run_elab`, `run_meta`,
 * `run_tac`, `by_elab`, `#eval`, `initialize`, `simproc`, elaborator
 * attributes), bypass or trust the compiler (`native_decide`, `decide +native`,
 * `implemented_by`, `extern`, `export`, `csimp`, `unsafe`), or set an option
 * outside `ALLOWED_OPTIONS` (in particular any `debug.*` option). */

import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { resolveLake } from "../packages/cli/src/lean/index.ts"
import { kernelAuditProgram, parseKernelAudit } from "../packages/cli/src/kernel-audit.ts"

/** Lakefile keys refused anywhere in `lakefile.toml` (package, library or
 * executable level, as a table, a dotted or quoted key, an inline table),
 * with why. Checked against Lake v4.34.0's configuration fields
 * (`Lake/Config/{Package,Lean,LeanLib}Config.lean`). */
const FORBIDDEN_LAKEFILE_KEYS = new Map([
  ...["leanOptions", "moreLeanArgs", "weakLeanArgs", "moreServerOptions", "moreServerArgs", "moreGlobalServerArgs"].map((k) => [k, "options and arguments would apply outside the sources this audit reads"]),
  ...["plugins", "dynlibs", "loadDynlibs", "precompileModules"].map((k) => [k, "native code would be loaded into Lean while the libraries are elaborated"]),
  ...["extraDepTargets", "needs"].map((k) => [k, "other build targets would run before the libraries are built"]),
  ["bootstrap", "the package would be built as Lean itself (bootstrap mode)"],
  ...["roots", "globs"].map((k) => [k, "a library would build modules other than its root module and the modules it imports, which is what the kernel audit imports"]),
])

function fail(message) {
  console.error(`check-lean-axioms: ${message}`)
  process.exitCode = 1
}

function libraryConfig(library) {
  const lakefile = readFileSync("lakefile.toml", "utf8")
  for (const block of lakefile.split(/^\s*\[\[lean_lib\]\]\s*$/m).slice(1)) {
    const name = /^\s*name\s*=\s*"([^"]+)"\s*$/m.exec(block)?.[1]
    if (name !== library) continue
    return {
      name,
      srcDir: /^\s*srcDir\s*=\s*"([^"]+)"\s*$/m.exec(block)?.[1] ?? ".",
    }
  }
  throw new Error(`library ${library} is not declared in lakefile.toml`)
}

/** The key paths of a TOML document (table headers `[a.b]` / `[[a.b]]`,
 * dotted keys `a.b = …`, keys of inline tables), each segment decoded as Lake
 * decodes it (basic strings: `\b \t \n \f \r \" \\ \uXXXX \UXXXXXXXX`;
 * literal strings verbatim). Lexical and conservative: a word or quoted word
 * followed by `=` is a key wherever it appears, so no key Lake reads is
 * missed. */
function tomlKeyPaths(text) {
  const tokens = []
  const decodeBasic = (raw) =>
    raw.replace(/\\(?:u([0-9a-fA-F]{4})|U([0-9a-fA-F]{8})|([\s\S]))/g, (_, u4, u8, c) => {
      if (u4 !== undefined || u8 !== undefined) return String.fromCodePoint(Number.parseInt(u4 ?? u8, 16))
      return { b: "\b", t: "\t", n: "\n", f: "\f", r: "\r", '"': '"', "\\": "\\" }[c] ?? c
    })
  let i = 0
  while (i < text.length) {
    const c = text[i]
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
      tokens.push({ k: "word", v: m[0] })
      i += m[0].length
    }
  }
  const pathAt = (from) => {
    const parts = []
    let j = from
    while (tokens[j]?.k === "word") {
      parts.push(tokens[j].v)
      if (tokens[j + 1]?.k !== ".") {
        j += 1
        break
      }
      j += 2
    }
    return { parts, next: j }
  }
  const paths = []
  for (let j = 0; j < tokens.length; j++) {
    if ((j === 0 || tokens[j - 1].k === "nl") && tokens[j].k === "[") {
      const array = tokens[j + 1]?.k === "["
      paths.push({ parts: pathAt(array ? j + 2 : j + 1).parts, header: array ? "array" : "table" })
      continue
    }
    if (tokens[j].k === "word" && (j === 0 || tokens[j - 1].k !== ".")) {
      const { parts, next } = pathAt(j)
      if (tokens[next]?.k === "=") paths.push({ parts, header: null })
    }
  }
  return paths
}

/** The `[[require]]` tables of a lakefile: `{ name, path }` (the values as
 * plain basic strings; anything else is not located and is refused). */
function requireTables(text) {
  return text.split(/^\s*\[\[\s*require\s*\]\]\s*(?:#.*)?$/m).slice(1).map((block) => {
    const body = block.split(/^\s*\[/m)[0]
    const value = (key) => new RegExp(`^\\s*${key}\\s*=\\s*"([^"\\\\]*)"\\s*(?:#.*)?$`, "m").exec(body)?.[1] ?? null
    return { name: value("name"), path: value("path") }
  })
}

/** Check the lakefile of the package at `dir` and, recursively, of every
 * package it requires; return every package directory (the audited package
 * first). A dependency is allowed only as a `[[require]]` table whose package
 * is found (its `path`, else `.lake/packages/<name>`), is configured by a
 * `lakefile.toml` (a `lakefile.lean` runs arbitrary code at configuration
 * time) and passes this same check: its modules are then audited, replayed
 * and scanned like the package's own. */
function checkPackages(dir = ".", seen = new Map()) {
  const real = path.resolve(dir)
  if (seen.has(real)) return seen
  seen.set(real, path.relative(".", real) || ".")
  const where = (file) => path.relative(".", path.join(real, file)) || file
  if (existsSync(path.join(real, "lakefile.lean"))) {
    fail(`${where("lakefile.lean")}: a Lean lakefile runs arbitrary code at configuration time; the audited packages use lakefile.toml only`)
  }
  const lakefile = path.join(real, "lakefile.toml")
  if (!existsSync(lakefile)) {
    fail(`${where("lakefile.toml")}: missing; the audited packages are configured by lakefile.toml`)
    return seen
  }
  const text = readFileSync(lakefile, "utf8")
  const refused = new Set()
  for (const { parts, header } of tomlKeyPaths(text)) {
    if (parts[0] === "require" && !(header === "array" && parts.length === 1)) {
      fail(`${where("lakefile.toml")}: require is not allowed as ${JSON.stringify(parts.join("."))} (write dependencies as [[require]] tables, which this audit follows)`)
      continue
    }
    for (const part of parts) {
      const why = FORBIDDEN_LAKEFILE_KEYS.get(part)
      if (why === undefined || refused.has(part)) continue
      refused.add(part)
      fail(`${where("lakefile.toml")}: ${part} is not allowed (${why}; key ${JSON.stringify(parts.join("."))})`)
    }
  }
  for (const { name, path: depPath } of requireTables(text)) {
    const candidate = depPath !== null ? path.resolve(real, depPath) : name !== null ? path.join(real, ".lake", "packages", name) : null
    if (candidate === null || !existsSync(candidate)) {
      fail(`${where("lakefile.toml")}: the dependency ${name ?? "(unnamed)"} cannot be located (a plain \`path\`, or \`.lake/packages/<name>\`), so it cannot be audited`)
      continue
    }
    checkPackages(candidate, seen)
  }
  return seen
}

function walkLeanFiles(target, files = []) {
  const info = statSync(target, { throwIfNoEntry: false })
  if (info === undefined) return files
  if (info.isFile()) {
    if (target.endsWith(".lean")) files.push(target)
    return files
  }
  for (const entry of readdirSync(target).sort()) walkLeanFiles(path.join(target, entry), files)
  return files
}

function sourceFiles({ name, srcDir }) {
  const modulePath = name.split(".").join(path.sep)
  return [
    ...walkLeanFiles(path.join(srcDir, `${modulePath}.lean`)),
    ...walkLeanFiles(path.join(srcDir, modulePath)),
  ].sort()
}

/* Lean's identifier characters (`Init/Meta/Defs.lean`, v4.34.0): `isIdFirst`
 * is an ASCII letter, `_` or a letter-like character; `isIdRest` adds ASCII
 * digits, `'`, `!`, `?` and subscripts. `«…»` escapes a whole identifier part,
 * which ends at `»` unless a `.` continues the name. */
function isLetterLike(c) {
  return (c >= 0x3b1 && c <= 0x3c9 && c !== 0x3bb) || (c >= 0x391 && c <= 0x3a9 && c !== 0x3a0 && c !== 0x3a3) ||
    (c >= 0x3ca && c <= 0x3fb) || (c >= 0x1f00 && c <= 0x1ffe) || (c >= 0x2100 && c <= 0x214f) ||
    (c >= 0x1d49c && c <= 0x1d59f) || (c >= 0xc0 && c <= 0xff && c !== 0xd7 && c !== 0xf7) || (c >= 0x100 && c <= 0x17f)
}
const isDigit = (c) => c >= 0x30 && c <= 0x39
const isIdFirst = (c) => (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || c === 0x5f || isLetterLike(c)
const isIdRest = (c) => isIdFirst(c) || isDigit(c) || c === 0x27 || c === 0x21 || c === 0x3f ||
  (c >= 0x2080 && c <= 0x2089) || (c >= 0x2090 && c <= 0x209c) || (c >= 0x1d62 && c <= 0x1d6a) || c === 0x2c7c

/** The code point that ends just before UTF-16 offset `at`, with its start. */
function codePointBefore(text, at) {
  const low = text.charCodeAt(at - 1)
  if (at >= 2 && low >= 0xdc00 && low <= 0xdfff) {
    const high = text.charCodeAt(at - 2)
    if (high >= 0xd800 && high <= 0xdbff) return { cp: text.codePointAt(at - 2), start: at - 2 }
  }
  return { cp: low, start: at - 1 }
}

/** Does the character at offset `at` of the stripped text continue an
 * identifier (so `'` there is not a character literal, `r"` not a raw string,
 * `sorry` not the keyword)? Lean lexes the run of `isIdRest` characters
 * before `at` left to right: a numeral (`1`, `0x1F`) or a lone `!`/`?`/`'` is
 * not an identifier; the first `isIdFirst` character starts one, which then
 * runs up to `at`. `truncated`: `text` is a window that starts after the start
 * of the file; a run reaching its start cannot be judged, and the file is
 * refused rather than guessed. */
function continuesIdentifier(text, at, truncated) {
  let start = at
  while (start > 0) {
    const { cp, start: s } = codePointBefore(text, start)
    if (!isIdRest(cp)) break
    start = s
  }
  if (start === 0 && truncated && at > 0) throw new Unscannable(`an identifier or numeral of more than ${CONTEXT} characters next to a string literal`)
  const run = text.slice(start, at)
  for (let i = 0; i < run.length;) {
    const cp = run.codePointAt(i)
    if (isDigit(cp)) {
      const numeral = /^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|0[oO][0-7]+|\d+(?:[eE]\d+)?)/.exec(run.slice(i))
      i += numeral[0].length
      continue
    }
    if (isIdFirst(cp)) return true
    i += cp > 0xffff ? 2 : 1
  }
  return false
}

const CHAR_LITERAL = /^'(?:\\(?:x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|[\\'"ntr0])|[^\\'\n])'/u
const blankText = (text) => text.replace(/[^\n]/g, " ")
/** An interpolation body cannot start with these (it is a term). */
const NOT_A_TERM_START = /[\\})\],;:=|]/
const SPACE = /\s*/y

/** A lexing of the source is not unique past this many alternative paths (or
 * a nested literal is ambiguous inside an interpolation): the file is
 * refused, never scanned partially. */
const MAX_LEXING_PATHS = 4096
/** Characters of stripped text carried into the next path, so that a match
 * across a string literal (an attribute list, a `set_option`) is still seen. */
const CONTEXT = 512

class Unscannable extends Error {}

/** The stripped text of a Lean source: comments, string/char literals and
 * `«escaped»` identifier parts blanked, every offset kept (UTF-16 offsets,
 * newlines kept, so a match's offset is its offset in the source).
 *
 * A string literal is read the way Lean may read it: plainly (it ends at the
 * first unescaped `"`) or as an interpolated string (`s!"…{e}…"`, `m!`, `f!`,
 * `throwError "…"`, `throwErrorAt t "…"`, `trace[c] "…"`, any user syntax
 * taking `interpolatedStr`), where the text between `{` and its `}` is CODE,
 * itself lexed recursively. Which one applies depends on the grammar, not on
 * the text, so the scan does not guess: when both readings end at the same
 * offset, the interpolated one is used (its bodies are scanned as code: a
 * plain string such as `"{sorry}"` is refused, conservatively); when they end
 * at different offsets, BOTH continuations are lexed and every one is
 * scanned. The result is the list of text windows to scan, each with the
 * offset where its new text starts. */
function lexLean(source) {
  const n = source.length
  const emit = (st, text) => {
    st.text += text
    st.pos += text.length
  }
  const emitBlankTo = (st, end) => emit(st, blankText(source.slice(st.pos, end)))

  /** `{ end, text }` of the literal at `at` read as an interpolated string,
   * or `null` when it cannot be one (unterminated, or a body that is not a
   * term). */
  function interpolated(at) {
    const st = { text: " ", pos: at + 1, truncated: false }
    while (st.pos < n) {
      const c = source[st.pos]
      if (c === '"') {
        emit(st, " ")
        return { end: st.pos, text: st.text }
      }
      if (c === "\\") {
        emitBlankTo(st, Math.min(st.pos + 2, n))
        continue
      }
      if (c === "{") {
        emit(st, " ")
        SPACE.lastIndex = st.pos
        SPACE.exec(source)
        if (SPACE.lastIndex >= n || NOT_A_TERM_START.test(source[SPACE.lastIndex])) return null
        const stop = code(st, true)
        if (stop.ambiguousAt !== undefined) throw new Unscannable("a string literal inside an interpolation can be read two ways")
        if (source[st.pos] !== "}") return null
        emit(st, " ")
        continue
      }
      emitBlankTo(st, st.pos + 1)
    }
    return null
  }

  function plainEnd(at) {
    let i = at + 1
    while (i < n && source[i] !== '"') i += source[i] === "\\" ? 2 : 1
    return Math.min(i + 1, n)
  }

  /** Lex code from `st.pos`: to the end of the file, to the `}` closing an
   * interpolation body (`inBody`, not consumed), or to a string literal
   * whose two readings end at different offsets (`ambiguousAt`). */
  function code(st, inBody) {
    let depth = 0
    while (st.pos < n) {
      const i = st.pos
      const c = source[i]
      const d = source[i + 1]
      if (c === "-" && d === "-") {
        const end = source.indexOf("\n", i)
        emitBlankTo(st, end === -1 ? n : end)
        continue
      }
      if (c === "/" && d === "-") {
        let nest = 0
        let at = i
        while (at < n) {
          if (source[at] === "/" && source[at + 1] === "-") {
            nest += 1
            at += 2
          } else if (source[at] === "-" && source[at + 1] === "/") {
            nest -= 1
            at += 2
            if (nest === 0) break
          } else at += 1
        }
        emitBlankTo(st, Math.min(at, n))
        continue
      }
      if (c === "r" && !continuesIdentifier(st.text, st.text.length, st.truncated)) {
        const raw = /^r(#*)"/.exec(source.slice(i, i + 64))
        if (raw !== null) {
          const close = `"${raw[1]}`
          const end = source.indexOf(close, i + raw[0].length)
          emitBlankTo(st, end === -1 ? n : end + close.length)
          continue
        }
      }
      if (c === '"') {
        const plain = plainEnd(i)
        const interp = interpolated(i)
        if (interp === null) emitBlankTo(st, plain)
        else if (interp.end === plain) emit(st, interp.text)
        else if (inBody) throw new Unscannable("a string literal inside an interpolation can be read two ways")
        else return { ambiguousAt: i, plain, interp }
        continue
      }
      if (c === "'" && !continuesIdentifier(st.text, st.text.length, st.truncated)) {
        const char = CHAR_LITERAL.exec(source.slice(i, i + 16))
        if (char !== null) {
          emitBlankTo(st, i + char[0].length)
          continue
        }
      }
      if (c === "«") {
        const end = source.indexOf("»", i)
        const stop = end === -1 ? n : end + 1
        // An identifier part: never a keyword; `»` ends the identifier.
        emit(st, source.slice(i, stop - 1).replace(/[^\n]/g, "_") + " ")
        continue
      }
      if (inBody) {
        if (c === "{") depth += 1
        else if (c === "}") {
          if (depth === 0) return {}
          depth -= 1
        }
      }
      emit(st, c)
    }
    return {}
  }

  const windows = []
  const seen = new Set()
  const todo = [{ pos: 0, context: "" }]
  while (todo.length > 0) {
    const { pos, context } = todo.pop()
    const key = `${pos}\u0000${context}`
    if (seen.has(key)) continue
    seen.add(key)
    if (seen.size > MAX_LEXING_PATHS) throw new Unscannable(`more than ${MAX_LEXING_PATHS} ways to read its string literals`)
    const base = pos - context.length
    const st = { text: context, pos, truncated: base > 0 }
    const stop = code(st, false)
    if (stop.ambiguousAt === undefined) {
      windows.push({ base, text: st.text, from: context.length, truncated: base > 0 })
      continue
    }
    for (const [end, literal] of [[stop.plain, blankText(source.slice(stop.ambiguousAt, stop.plain))], [stop.interp.end, stop.interp.text]]) {
      const text = st.text + literal
      windows.push({ base, text, from: context.length, truncated: base > 0 })
      todo.push({ pos: end, context: text.slice(-CONTEXT) })
    }
  }
  return windows
}

/** Refused words, matched on the stripped text, then kept only where Lean
 * reads them as the keyword / the name itself: not continuing an identifier
 * (`x.axiom`, `my_sorry`, `sorry'`) — judged by Lean's identifier rules on the
 * characters around, the source character after (`sorry«x»` is `sorry`). */
const FORBIDDEN_WORD = new RegExp(
  "(?:" +
    [
      // Unproved assumptions and trusting the compiler.
      "axiom", "sorry", "admit", "native_decide",
      // Compiled code that is not the kernel definition.
      "unsafe", "implemented_by", "extern", "csimp",
      // User code run while the library is elaborated or imported.
      "run_cmd", "run_elab", "run_meta", "run_tac", "by_elab", "elab", "elab_rules", "initialize", "builtin_initialize",
      "simproc", "dsimproc", "simproc_decl", "dsimproc_decl",
      // The compiler-trust axioms and environment surgery, qualified or not.
      "sorryAx", "ofReduceBool", "ofReduceNat", "trustCompiler", "reduceBool", "reduceNat",
      "addDecl[\\w'!?]*", "addAndCompile[\\w'!?]*", "modifyEnv", "setEnv", "skipKernelTC",
      // A `native := true` configuration field.
      "native\\s*:=",
    ].join("|") +
    ")|#eval!?|\\+\\s*native",
  "gu",
)

/** Attributes refused inside `@[…]` and `attribute […]`. */
const FORBIDDEN_ATTRIBUTE = /(?<![\w.])(?:implemented_by|extern|export|csimp|init|builtin_\w+|command_elab|term_elab|tactic|simproc|sevalproc|delab|app_delab)(?![\w'!?])/u

/** Options an audited library may set (`set_option`): resource limits,
 * implicit-binder policy, linters, pretty-printing and tracing. None of them
 * changes what the kernel checks; everything else (`debug.*`, `Elab.*`,
 * `compiler.*`, `interpreter.*`, `bootstrap.*`, …) is refused. */
const ALLOWED_OPTIONS = [
  /^maxHeartbeats$/, /^maxRecDepth$/, /^synthInstance\.maxHeartbeats$/, /^synthInstance\.maxSize$/,
  /^autoImplicit$/, /^relaxedAutoImplicit$/, /^linter\.[\w.]+$/, /^pp\.[\w.]+$/, /^trace\.[\w.]+$/,
]

function lineOf(source, offset) {
  return source.slice(0, offset).split("\n").length
}

/** Is the word matched at `at`..`end` of `text` (window) a whole Lean token? */
function isWholeWord(text, at, truncated, source, sourceEnd) {
  if (at > 0 && (text[at - 1] === "." || continuesIdentifier(text, at, truncated))) return false
  const next = source.codePointAt(sourceEnd)
  return next === undefined || !isIdRest(next)
}

/** The stripped text of `text[from, to)` with each `«escaped»` identifier
 * part restored from the source, without its guillemets. */
function unescapeIdentifiers(text, base, from, to, source) {
  let out = ""
  for (let i = from; i < to;) {
    if (source[base + i] === "«" && text[i] === "_") {
      const end = source.indexOf("»", base + i)
      const stop = end === -1 ? source.length : end + 1
      out += source.slice(base + i + 1, end === -1 ? stop : end)
      i = stop - base
      continue
    }
    out += text[i]
    i += 1
  }
  return out
}

/** The option name after `set_option` at `at` (window offset): dotted parts,
 * each an identifier run or a `«…»` part, whitespace allowed before it. */
function optionName(text, base, at, source) {
  let i = at
  while (i < text.length && /\s/.test(text[i])) i += 1
  const parts = []
  for (;;) {
    if (source[base + i] === "«" && text[i] === "_") {
      const end = source.indexOf("»", base + i)
      if (end === -1) break
      parts.push(source.slice(base + i + 1, end))
      i = end + 1 - base
    } else {
      let j = i
      while (j < text.length && isIdRest(text.codePointAt(j))) j += text.codePointAt(j) > 0xffff ? 2 : 1
      if (j === i) break
      parts.push(text.slice(i, j))
      i = j
    }
    if (text[i] !== ".") break
    i += 1
  }
  return parts.join(".")
}

function scanSources(files) {
  let clean = true
  const reported = new Set()
  const report = (file, source, offset, message) => {
    const key = `${file}\u0000${offset}\u0000${message}`
    if (reported.has(key)) return
    reported.add(key)
    fail(`${file}:${lineOf(source, offset)}: ${message}`)
    clean = false
  }
  for (const file of files) {
    const source = readFileSync(file, "utf8")
    try {
      scanWindows(file, source, report)
    } catch (error) {
      if (!(error instanceof Unscannable)) throw error
      report(file, source, 0, `the scan cannot lex this file: ${error.message}; simplify the string literals`)
    }
  }
  return clean
}

function scanWindows(file, source, report) {
  for (const { base, text, from, truncated } of lexLean(source)) {
    // Report what touches the window's new text (the context was scanned
    // by the path that produced it).
    const fresh = (match) => match.index + match[0].length > from
    for (const match of text.matchAll(FORBIDDEN_WORD)) {
      if (!fresh(match)) continue
      const word = /^[\p{L}_]/u.test(match[0])
      if (word && !isWholeWord(text, match.index, truncated, source, base + match.index + match[0].length)) continue
      report(file, source, base + match.index, `forbidden Lean token ${JSON.stringify(match[0].replace(/\s+/g, " "))}`)
    }
    for (const match of text.matchAll(/@\[([^\]]*)\]|attribute\s*\[([^\]]*)\]/gu)) {
      if (!fresh(match)) continue
      if (match[0][0] === "a" && !isWholeWord(text, match.index, truncated, source, base + match.index + "attribute".length)) continue
      const open = match.index + match[0].indexOf("[") + 1
      const inner = unescapeIdentifiers(text, base, open, match.index + match[0].length - 1, source)
      const attribute = FORBIDDEN_ATTRIBUTE.exec(inner)
      if (attribute !== null) report(file, source, base + match.index, `forbidden Lean attribute ${JSON.stringify(attribute[0])}`)
    }
    for (const match of text.matchAll(/set_option/gu)) {
      if (!fresh(match)) continue
      const end = match.index + match[0].length
      if (!isWholeWord(text, match.index, truncated, source, base + end)) continue
      const option = optionName(text, base, end, source)
      if (!ALLOWED_OPTIONS.some((allowed) => allowed.test(option))) {
        report(file, source, base + match.index, `forbidden Lean option ${JSON.stringify(option)} (allowed: resource limits, implicit binders, linter.*, pp.*, trace.*)`)
      }
    }
  }
}

function runLean(file) {
  const result = spawnSync(resolveLake().path, ["env", "lean", file], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  return {
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
    status: result.error === undefined ? (result.status ?? 1) : 1,
    error: result.error,
  }
}

const named = (finding) => `${finding.decl}${finding.module === null ? "" : ` (module ${finding.module})`}`

function kernelAudit(library, tempDir) {
  const file = path.join(tempDir, "KernelAudit.lean")
  writeFileSync(file, kernelAuditProgram(library))
  const result = runLean(file)
  if (result.error !== undefined) throw result.error
  const audit = parseKernelAudit(result.output)
  if (result.status !== 0 || audit.summary === null) {
    const tail = result.output.split(tempDir).join("<audit>").trim().split("\n").slice(-10).join("\n")
    throw new Error(`the kernel audit of ${library} did not complete (exit ${result.status}):\n${tail}`)
  }
  for (const finding of audit.findings) {
    switch (finding.kind) {
      case "uses-axiom":
        fail(`${finding.decl} depends on disallowed axiom ${finding.detail}`)
        break
      case "replay":
        fail(`kernel replay rejected ${named(finding)}: ${finding.detail}`)
        break
      case "axiom":
      case "unsafe":
      case "redeclare":
      case "reserved":
        fail(`${named(finding)}: ${finding.detail}`)
        break
      default:
        fail(`module ${finding.module}: ${finding.detail}`)
    }
  }
  return { clean: audit.findings.length === 0, summary: audit.summary }
}

/** The source file of each module outside the toolchain the library imports:
 * `<package>/<srcDir>/<A/B>.lean` for a source directory of an audited
 * package (see `checkPackages`). A module whose source cannot be found fails
 * the audit (the scan must read every module whose declarations it vouches
 * for); a module found under two source directories has both scanned. */
function moduleSources(moduleNames, packages) {
  const dirs = []
  for (const pkg of packages) {
    const lakefile = path.join(pkg, "lakefile.toml")
    if (!existsSync(lakefile)) continue
    const srcDirs = new Set([".", ...[...readFileSync(lakefile, "utf8").matchAll(/^\s*srcDir\s*=\s*"([^"]+)"\s*$/gm)].map((m) => m[1])])
    for (const d of [...srcDirs].sort()) dirs.push(path.join(pkg, d))
  }
  const files = []
  for (const module of moduleNames) {
    const found = dirs.map((dir) => path.join(dir, ...module.split(".")) + ".lean").filter((file) => existsSync(file))
    if (found.length === 0) fail(`module ${module}: no source file under the audited packages' source directories (${dirs.join(", ")}); the scan cannot read it`)
    files.push(...found)
  }
  return files
}

function main() {
  const library = process.argv[2]
  if (library === undefined || !/^[A-Z][A-Za-z0-9_.]*$/.test(library)) {
    console.error("usage: node scripts/check-lean-axioms.mjs <LeanLibrary>")
    process.exit(2)
  }

  const config = libraryConfig(library)
  const libraryFiles = sourceFiles(config)
  if (libraryFiles.length === 0) throw new Error(`no Lean sources found for ${library}`)

  const failedBefore = process.exitCode === 1
  const packages = [...checkPackages().values()]
  const lakefileClean = !failedBefore && process.exitCode !== 1
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "tslean-axioms-"))
  try {
    let audit
    try {
      audit = kernelAudit(library, tempDir)
    } catch (error) {
      // No module list without the audit: the library's own files are still scanned.
      scanSources(libraryFiles)
      throw error
    }
    const { clean, summary } = audit
    // The library's own files and every module outside the toolchain it
    // imports (the environment says which; the scan reads their sources).
    const files = [...new Set([...libraryFiles, ...moduleSources(summary.moduleNames, packages)].map((f) => path.normalize(f)))].sort()
    const sourceClean = scanSources(files)
    if (lakefileClean && sourceClean && clean && process.exitCode !== 1) {
      console.log(
        `check-lean-axioms: ${library}: ${files.length} source files; ${summary.declarations} declarations in ${summary.modules} modules outside the toolchain, ` +
          `${summary.replayed} kernel-replayed (${summary.skipped} partial/unsafe, outside the logic) in ${summary.replayMs} ms; clean`,
      )
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
}

try {
  main()
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
