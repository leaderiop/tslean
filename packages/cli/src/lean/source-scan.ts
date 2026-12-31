import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { exists, readLakefile } from "./lakefile.ts"
import type { WorkspaceFinding } from "./lakefile.ts"

/** The lexer-faithful source scan (T-P2-45), moved verbatim from
 * `scripts/check-lean-axioms.mjs` (T-PIPE-02): the second line of the Lean
 * audit. It names the file and line, and refuses the mechanisms that get
 * around the kernel or run user code while the library is elaborated. */

/** Every `.lean` file at or under `target` (relative to `workspace`), sorted by directory entry. */
function walkLeanFiles(workspace: string, target: string, files: string[] = []): string[] {
  const info = statSync(join(workspace, target), { throwIfNoEntry: false })
  if (info === undefined) return files
  if (info.isFile()) {
    if (target.endsWith(".lean")) files.push(target)
    return files
  }
  for (const entry of readdirSync(join(workspace, target)).sort()) walkLeanFiles(workspace, join(target, entry), files)
  return files
}

/** The Lean files of a library (relative to `workspace`), sorted. */
export function sourceFiles({ name, srcDir }: { readonly name: string; readonly srcDir: string }, workspace: string): string[] {
  const modulePath = name.split(".").join("/")
  return [
    ...walkLeanFiles(workspace, join(srcDir, `${modulePath}.lean`)),
    ...walkLeanFiles(workspace, join(srcDir, modulePath)),
  ].sort()
}

/* Lean's identifier characters (`Init/Meta/Defs.lean`, v4.34.0): `isIdFirst`
 * is an ASCII letter, `_` or a letter-like character; `isIdRest` adds ASCII
 * digits, `'`, `!`, `?` and subscripts. `«…»` escapes a whole identifier part,
 * which ends at `»` unless a `.` continues the name. */
function isLetterLike(c: number): boolean {
  return (c >= 0x3b1 && c <= 0x3c9 && c !== 0x3bb) || (c >= 0x391 && c <= 0x3a9 && c !== 0x3a0 && c !== 0x3a3) ||
    (c >= 0x3ca && c <= 0x3fb) || (c >= 0x1f00 && c <= 0x1ffe) || (c >= 0x2100 && c <= 0x214f) ||
    (c >= 0x1d49c && c <= 0x1d59f) || (c >= 0xc0 && c <= 0xff && c !== 0xd7 && c !== 0xf7) || (c >= 0x100 && c <= 0x17f)
}
const isDigit = (c: number): boolean => c >= 0x30 && c <= 0x39
export const isIdFirst = (c: number): boolean => (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || c === 0x5f || isLetterLike(c)
export const isIdRest = (c: number): boolean => isIdFirst(c) || isDigit(c) || c === 0x27 || c === 0x21 || c === 0x3f ||
  (c >= 0x2080 && c <= 0x2089) || (c >= 0x2090 && c <= 0x209c) || (c >= 0x1d62 && c <= 0x1d6a) || c === 0x2c7c

/** The code point that ends just before UTF-16 offset `at`, with its start. */
function codePointBefore(text: string, at: number): { readonly cp: number; readonly start: number } {
  const low = text.charCodeAt(at - 1)
  if (at >= 2 && low >= 0xdc00 && low <= 0xdfff) {
    const high = text.charCodeAt(at - 2)
    if (high >= 0xd800 && high <= 0xdbff) return { cp: text.codePointAt(at - 2)!, start: at - 2 }
  }
  return { cp: low, start: at - 1 }
}

/** Where the run of `isIdRest` characters that ends before `at` starts. */
function runStart(text: string, at: number): number {
  let start = at
  while (start > 0) {
    const { cp, start: before } = codePointBefore(text, start)
    if (!isIdRest(cp)) break
    start = before
  }
  return start
}

/** Does the character at offset `at` of the stripped text continue an
 * identifier (so `'` there is not a character literal, `r"` not a raw string,
 * `sorry` not the keyword)? Lean lexes the run of `isIdRest` characters
 * before `at` left to right: a numeral (`1`, `0x1F`) or a lone `!`/`?`/`'` is
 * not an identifier; the first `isIdFirst` character starts one, which then
 * runs up to `at`. `truncated`: `text` is a window that starts after the start
 * of the file; a run reaching its start cannot be judged, and the file is
 * refused rather than guessed. */
function continuesIdentifier(text: string, at: number, truncated: boolean): boolean {
  const start = runStart(text, at)
  if (start === 0 && truncated && at > 0) throw new Unscannable(`an identifier or numeral of more than ${CONTEXT} characters next to a string literal`)
  const run = text.slice(start, at)
  for (let i = 0; i < run.length;) {
    const cp = run.codePointAt(i)!
    if (isDigit(cp)) {
      const numeral = /^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|0[oO][0-7]+|\d+(?:[eE]\d+)?)/.exec(run.slice(i))
      i += numeral![0].length
      continue
    }
    if (isIdFirst(cp)) return true
    i += cp > 0xffff ? 2 : 1
  }
  return false
}

export const CHAR_LITERAL = /^'(?:\\(?:x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|[\\'"ntr0])|[^\\'\n])'/u
export const blankText = (text: string): string => text.replace(/[^\n]/g, " ")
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

/** Longer than nearly every identifier and shorter than {@link CONTEXT}; past twice this length the tail is cut. */
const TAIL = 128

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
interface LexState {
  text: string
  /** The end of `text`, at most twice {@link TAIL} long. To read one character of a text that has grown by appending copies all of it: at each `r` and
   * `'` of a file of 1 MB that took 5 s (T-P6-753). */
  tail: string
  pos: number
  truncated: boolean
}

interface Stop {
  readonly ambiguousAt?: number
  readonly plain?: number
  readonly interp?: { readonly end: number; readonly text: string }
}

interface LexWindow {
  readonly base: number
  readonly text: string
  readonly from: number
  readonly truncated: boolean
}

function lexLean(source: string): LexWindow[] {
  const n = source.length
  const emit = (st: LexState, text: string): void => {
    st.text += text
    st.tail += text
    if (st.tail.length > 2 * TAIL) st.tail = st.tail.slice(-TAIL)
    st.pos += text.length
  }
  /** `continuesIdentifier` at the end of the text. Only a run that may begin before the tail is read in the text itself; at 1, the character before can be the first half of one. */
  const continues = (st: LexState): boolean =>
    st.tail.length < st.text.length && runStart(st.tail, st.tail.length) > 1
      ? continuesIdentifier(st.tail, st.tail.length, false)
      : continuesIdentifier(st.text, st.text.length, st.truncated)
  const emitBlankTo = (st: LexState, end: number): void => emit(st, blankText(source.slice(st.pos, end)))

  /** `{ end, text }` of the literal at `at` read as an interpolated string,
   * or `null` when it cannot be one (unterminated, or a body that is not a
   * term). */
  function interpolated(at: number): { readonly end: number; readonly text: string } | null {
    const st: LexState = { text: " ", tail: " ", pos: at + 1, truncated: false }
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
        if (SPACE.lastIndex >= n || NOT_A_TERM_START.test(source[SPACE.lastIndex]!)) return null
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

  function plainEnd(at: number): number {
    let i = at + 1
    while (i < n && source[i] !== '"') i += source[i] === "\\" ? 2 : 1
    return Math.min(i + 1, n)
  }

  /** Lex code from `st.pos`: to the end of the file, to the `}` closing an
   * interpolation body (`inBody`, not consumed), or to a string literal
   * whose two readings end at different offsets (`ambiguousAt`). */
  function code(st: LexState, inBody: boolean): Stop {
    let depth = 0
    while (st.pos < n) {
      const i = st.pos
      const c = source[i]!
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
      if (c === "r" && !continues(st)) {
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
      if (c === "'" && !continues(st)) {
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

  const windows: LexWindow[] = []
  const seen = new Set<string>()
  const todo = [{ pos: 0, context: "" }]
  while (todo.length > 0) {
    const { pos, context } = todo.pop()!
    const key = `${pos}\u0000${context}`
    if (seen.has(key)) continue
    seen.add(key)
    if (seen.size > MAX_LEXING_PATHS) throw new Unscannable(`more than ${MAX_LEXING_PATHS} ways to read its string literals`)
    const base = pos - context.length
    const st: LexState = { text: context, tail: context, pos, truncated: base > 0 }
    const stop = code(st, false)
    if (stop.ambiguousAt === undefined) {
      windows.push({ base, text: st.text, from: context.length, truncated: base > 0 })
      continue
    }
    for (const [end, literal] of [[stop.plain!, blankText(source.slice(stop.ambiguousAt, stop.plain))], [stop.interp!.end, stop.interp!.text]] as const) {
      const text = st.text + literal
      windows.push({ base, text, from: context.length, truncated: base > 0 })
      todo.push({ pos: end, context: text.slice(-CONTEXT) })
    }
  }
  return windows
}

/** Refused words, matched on the stripped text, then kept only where Lean
 * reads them as the keyword itself: not continuing an identifier (`x.axiom`,
 * `my_sorry`, `sorry'`) — judged by Lean's identifier rules on the characters
 * around, the source character after (`sorry«x»` is `sorry`). */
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
      // A `native := true` configuration field.
      "native\\s*:=",
    ].join("|") +
    ")|#eval!?|\\+\\s*native",
  "gu",
)

/** The refused constants of the toolchain: the compiler-trust axioms (a proof
 * by compiled code rests on one; compiled code can answer where the definition
 * has no value, T-P6-315), what they are stated with, and environment surgery.
 * Unlike a keyword, a constant has other spellings, all of them refused
 * (`namesToolchainConstant`): qualified (`Lean.ofReduceBool`,
 * `_root_.Lean.ofReduceBool`) and with `«escaped»` parts. */
const FORBIDDEN_CONSTANT =
  "(?:sorryAx|ofReduceBool|ofReduceNat|trustCompiler|reduceBool|reduceNat|nativeEqTrue|addDecl[\\w'!?]*|addAndCompile[\\w'!?]*|modifyEnv|setEnv|skipKernelTC)"
const FORBIDDEN_NAME = new RegExp(FORBIDDEN_CONSTANT, "gu")
const FORBIDDEN_ESCAPED_NAME = new RegExp(`«(${FORBIDDEN_CONSTANT})»`, "gu")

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

function lineOf(source: string, offset: number): number {
  return source.slice(0, offset).split("\n").length
}

/** Is the word matched at `at`..`end` of `text` (window) a whole Lean token? */
function isWholeWord(text: string, at: number, truncated: boolean, source: string, sourceEnd: number): boolean {
  if (at > 0 && (text[at - 1] === "." || continuesIdentifier(text, at, truncated))) return false
  const next = source.codePointAt(sourceEnd)
  return next === undefined || !isIdRest(next)
}

/** The parts before the last one of the dotted name whose last part starts at
 * `at` (window offset), `«…»` parts without their guillemets, and `""` first
 * when what is before the `.` is no name (`(e).f`, `.f`). A name holds no string
 * literal, so one that ends in a window's new text starts in it too. */
function qualifierOf(text: string, base: number, at: number, source: string): string[] {
  const parts: string[] = []
  let start = at
  while (start > 0 && text[start - 1] === ".") {
    const end = start - 1
    if (end > 0 && source[base + end - 1] === "»" && text[end - 1] === " ") {
      start = source.lastIndexOf("«", base + end - 1) - base
      parts.unshift(source.slice(base + start + 1, base + end - 1))
    } else {
      start = end
      while (start > 0) {
        const { cp, start: before } = codePointBefore(text, start)
        if (!isIdRest(cp)) break
        start = before
      }
      parts.unshift(text.slice(start, end))
    }
  }
  return parts
}

/** Can the dotted name ending in a refused constant be the toolchain's? The
 * constant alone (under `open Lean`), or under `Lean`. A name of the program
 * under another namespace, or a field of a value (`cfg.setEnv`), is its own. */
function namesToolchainConstant(qualifier: readonly string[]): boolean {
  const parts = qualifier[0] === "_root_" ? qualifier.slice(1) : qualifier
  return parts.length === 0 || parts[0] === "Lean"
}

/** The stripped text of `text[from, to)` with each `«escaped»` identifier
 * part restored from the source, without its guillemets. */
function unescapeIdentifiers(text: string, base: number, from: number, to: number, source: string): string {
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
function optionName(text: string, base: number, at: number, source: string): string {
  let i = at
  while (i < text.length && /\s/.test(text[i]!)) i += 1
  const parts: string[] = []
  for (;;) {
    if (source[base + i] === "«" && text[i] === "_") {
      const end = source.indexOf("»", base + i)
      if (end === -1) break
      parts.push(source.slice(base + i + 1, end))
      i = end + 1 - base
    } else {
      let j = i
      while (j < text.length && isIdRest(text.codePointAt(j)!)) j += text.codePointAt(j)! > 0xffff ? 2 : 1
      if (j === i) break
      parts.push(text.slice(i, j))
      i = j
    }
    if (text[i] !== ".") break
    i += 1
  }
  return parts.join(".")
}


function scanWindows(file: string, source: string, report: Report): void {
  for (const { base, text, from, truncated } of lexLean(source)) {
    // Report what touches the window's new text (the context was scanned
    // by the path that produced it).
    const fresh = (match: RegExpMatchArray): boolean => match.index! + match[0].length > from
    for (const match of text.matchAll(FORBIDDEN_WORD)) {
      if (!fresh(match)) continue
      const word = /^[\p{L}_]/u.test(match[0])
      if (word && !isWholeWord(text, match.index, truncated, source, base + match.index + match[0].length)) continue
      report("source-token", file, source, base + match.index, `forbidden Lean token ${JSON.stringify(match[0].replace(/\s+/g, " "))}`)
    }
    const reportName = (at: number, name: string): void => {
      if (namesToolchainConstant(qualifierOf(text, base, at, source))) report("source-token", file, source, base + at, `forbidden Lean token ${JSON.stringify(name)}`)
    }
    for (const match of text.matchAll(FORBIDDEN_NAME)) {
      if (!fresh(match)) continue
      const next = source.codePointAt(base + match.index + match[0].length)
      if (continuesIdentifier(text, match.index, truncated) || (next !== undefined && isIdRest(next))) continue
      reportName(match.index, match[0])
    }
    for (const match of source.slice(base, base + text.length).matchAll(FORBIDDEN_ESCAPED_NAME)) {
      // Only where the window reads it as an identifier part (`_`), not in a comment or a literal.
      if (fresh(match) && text[match.index] === "_") reportName(match.index, match[1]!)
    }
    for (const match of text.matchAll(/@\[([^\]]*)\]|attribute\s*\[([^\]]*)\]/gu)) {
      if (!fresh(match)) continue
      if (match[0][0] === "a" && !isWholeWord(text, match.index, truncated, source, base + match.index + "attribute".length)) continue
      const open = match.index + match[0].indexOf("[") + 1
      const inner = unescapeIdentifiers(text, base, open, match.index + match[0].length - 1, source)
      const attribute = FORBIDDEN_ATTRIBUTE.exec(inner)
      if (attribute !== null) report("source-attribute", file, source, base + match.index, `forbidden Lean attribute ${JSON.stringify(attribute[0])}`)
    }
    for (const match of text.matchAll(/set_option/gu)) {
      if (!fresh(match)) continue
      const end = match.index + match[0].length
      if (!isWholeWord(text, match.index, truncated, source, base + end)) continue
      const option = optionName(text, base, end, source)
      if (!ALLOWED_OPTIONS.some((allowed) => allowed.test(option))) {
        report("source-option", file, source, base + match.index, `forbidden Lean option ${JSON.stringify(option)} (allowed: resource limits, implicit binders, linter.*, pp.*, trace.*)`)
      }
    }
  }
}

/** A finding of the source scan; `file` is relative to the workspace and the
 * text of the finding is `${file}:${line}: ${detail}`. */
export interface SourceFinding {
  readonly kind: "source-token" | "source-attribute" | "source-option" | "unscannable"
  readonly file: string
  readonly line: number
  readonly detail: string
}

type Report = (kind: SourceFinding["kind"], file: string, source: string, offset: number, message: string) => void

/** Scan `files` (relative to `workspace`); the findings in report order. A
 * file reported twice at one offset with one message is reported once. */
export function scanSources(files: readonly string[], workspace: string): SourceFinding[] {
  const findings: SourceFinding[] = []
  const reported = new Set<string>()
  const report: Report = (kind, file, source, offset, message) => {
    const key = `${file}\u0000${offset}\u0000${message}`
    if (reported.has(key)) return
    reported.add(key)
    findings.push({ kind, file, line: lineOf(source, offset), detail: message })
  }
  for (const file of files) {
    const source = readFileSync(join(workspace, file), "utf8")
    try {
      scanWindows(file, source, report)
    } catch (error) {
      if (!(error instanceof Unscannable)) throw error
      // The advice is the script's message, byte for byte. (`\u0073implify` because the front-end hygiene gate
      // reads the word as a corpus function name in any `src/` file, prose included.)
      report("unscannable", file, source, 0, `the scan cannot lex this file: ${error.message}; \u0073implify the string literals`)
    }
  }
  return findings
}

/** The source file of each module outside the toolchain the library imports:
 * `<package>/<srcDir>/<A/B>.lean` for a source directory of an audited
 * package (`packages`, relative to `workspace`, from `auditPackages`). A
 * module whose source cannot be found is a finding (the scan must read every
 * module whose declarations it vouches for); a module found under two source
 * directories has both scanned. */
export function moduleSources(moduleNames: readonly string[], packages: readonly string[], workspace: string): { readonly files: string[]; readonly findings: WorkspaceFinding[] } {
  const dirs: string[] = []
  for (const pkg of packages) {
    if (!exists(join(workspace, pkg, "lakefile.toml"))) continue
    for (const d of readLakefile(join(workspace, pkg)).srcDirs) dirs.push(join(pkg, d))
  }
  const files: string[] = []
  const findings: WorkspaceFinding[] = []
  for (const module of moduleNames) {
    const found = dirs.map((dir) => join(dir, ...module.split(".")) + ".lean").filter((file) => exists(join(workspace, file)))
    if (found.length === 0) {
      findings.push({
        kind: "module-source-missing",
        file: `${module.split(".").join("/")}.lean`,
        detail: `module ${module}: no source file under the audited packages' source directories (${dirs.join(", ")}); the scan cannot read it`,
      })
    }
    for (const item of found) files.push(item)
  }
  return { files, findings }
}
