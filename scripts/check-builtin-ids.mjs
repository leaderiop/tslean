#!/usr/bin/env node
/**
 * The built-in id gate (T-BLT-09, D-03 "Consequences", D-10 §2; check step 83).
 *
 * `packages/tsir/src/builtins/ref.ts` is the only parser and speller of `lib:es/…` / `x:es/…` ids. Three rules keep
 * it so; every finding is one `file:line: rule: detail` line and the exit status is 1.
 *
 * (a) `id-literal`: no `packages/*` source file outside `packages/tsir/src/builtins/**` holds, in code, the text
 *     `lib:es/`, `x:es/`, `#prototype`, `#constructor` or `Array#` (an id literal, an id-shape regex fragment, an
 *     `endsWith("#constructor")` / `includes("#prototype.")` test). Code means the tokens of the file as the
 *     TypeScript parser reads them: string, template and regular-expression literals count; comments never do, so a
 *     comment may cite `x:es/ObjectConstructor#keys`. Tests, goldens and scripts are not scanned (they spell real ids to test
 *     the parser). `pkg:` ids are not covered (Effect adapter rows spell them).
 *     Covered spellings, beyond one literal holding the fragment (T-BLT-27):
 *     - a regular expression literal after a statement header `)` (`if (ok) /^lib:es\//.test(id)`, `while`, `for`,
 *       `for await`, `with`) and after a block `}` (a function, class or control-flow body), which the lexer tells
 *       from a division (`(a + b) / 2`, `xs[i] / 2`, `{ a: 1 }.a / 2`, `` `${a}` / 2 ``) by what the bracket closed;
 *     - text assembled from pieces, each reported as "assembled" at the line of its first piece: a `+` chain of string
 *       and template literals (an operand that is not a literal reads as empty: `"x:" + kind + "es/"` is `x:es/`), a
 *       template literal's chunks across its substitutions (`` `lib:${p}es/` ``), `"lib:".concat("es/")` (any number of
 *       `.concat`s) and `["x:", "es/"].join("")` (a separator that is not a literal reads as empty).
 *     Closed residue (stated, not hidden):
 *     - a `/` after a `)` or `}` the lexer cannot classify (a `{` after `:`, which is `case 1: {` or an object value, an
 *       unbalanced bracket) is read BOTH ways, as a regular expression and, from that slash on, as a division, and a
 *       fragment found in either reading is reported (fail closed: a false red is fixed by rewording; a false green is
 *       the bug). More than 16 such slashes in one file is itself a finding, not a hang. An undecided slash inside a
 *       template substitution is read as a regular expression only. A postfix `x++ / 2` is read as a regular expression.
 *     - outside the gate's reach (it catches the idiom, not an adversary): `String.fromCharCode`, `.split().reverse()`,
 *       character arithmetic, `eval`-built text, `s += "es/"` across statements, other string methods on a literal,
 *       and values read from other modules.
 *     The assembled-text check does not run inside `packages/tsir/src/builtins/**`, which spells ids on purpose.
 * (b) `form-id`: `FORM_IDS` (`packages/tsir/src/builtins/forms.ts`) and the specifications agree both ways. Every
 *     `FormId` is named in backticks in EL-COMP-014 §6.3, EL-COMP-015 or EL-COMP-012 §6 (`Array.<member>[:variant]`
 *     in a table row stands for each backticked member name of that row's first cell); every backticked token of
 *     those texts that is a call form (a token shaped `<Owner>.<member>[:variant]` whose owner has a `FormId`, in
 *     a `Form` / `FormId`s table column or in a paragraph about "call form"s) is a `FormId`.
 * (c) `catalogue-import`: `packages/tsir/src/builtins/**` imports no `node:` module, no `typescript` and no
 *     `effect` / `@effect/*` module: the catalogue is data both the front end and the translator read.
 *
 * Usage:
 *   node scripts/check-builtin-ids.mjs              exit 0 clean, 1 findings
 *   node scripts/check-builtin-ids.mjs --self-test  run rules (a)-(c) on in-memory samples
 *   node scripts/check-builtin-ids.mjs --root <dir> scan <dir> (a tree shaped like the repository)
 */
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

export const FORMS_FILE = "packages/tsir/src/builtins/forms.ts"
export const SPEC_SOURCES = [
  { file: "spec/components/014-jsarray-semantics.md", heading: /^###\s+6\.3\b/ },
  { file: "spec/components/015-jscollections-semantics.md", heading: null },
  { file: "spec/components/012-jsstring-semantics.md", heading: /^##\s+6\.\s/ },
]
const BUILTINS_DIR = "packages/tsir/src/builtins/"
const SOURCE = /\.(?:ts|mts|tsx)$/
const ID_FRAGMENTS = ["lib:es/", "x:es/", ":es/", ":es\\/", "#prototype", "#constructor", "Array#"]

const isPackageSource = (file) => /^packages\/[^/]+\/src\//.test(file) && SOURCE.test(file) && !file.endsWith(".d.ts")
const lineOf = (text, offset) => text.slice(0, offset).split("\n").length

const REGEX_AFTER_WORD = new Set(["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do", "yield", "await", "instanceof"])
/** A `(` right after one of these opens a statement header: the `)` that closes it ends a statement, so a `/` after it is a regex. */
const STATEMENT_HEADERS = new Set(["if", "while", "for", "with"])
/** A `{` right after one of these opens an object literal (an expression), not a block. */
const OBJECT_AFTER_WORD = new Set(["return", "typeof", "delete", "void", "throw", "new", "yield", "await", "in", "of", "instanceof", "default"])
const OBJECT_AFTER_PUNCT = new Set(["=", "(", "[", ",", "?", "!", "&", "|", "+", "-", "*", "%", "<", "~", "^", "."])
/** What a closing bracket means for the token after it: a statement ended, an expression ended, or the lexer cannot tell. */
const ENDS = { header: "stmt", block: "stmt", expr: "expr", object: "expr", unknown: "unknown" }
/** At most this many undecidable slashes of one file are read both ways; one more is reported (the lexer never loops or grows without bound). */
export const MAX_FORKS = 16
/** Template literals nested deeper than this are read as text from there on (the lexer recurses once per level). */
const MAX_TEMPLATE_DEPTH = 64

/** What a `{` opens, from the token before it: a `block`, an `object` literal, or `unknown` (after `:`: `case 1: {` or `{ k: {`). */
function braceKind(prev) {
  if (prev === undefined) return "block"
  if (prev.type === "id") return OBJECT_AFTER_WORD.has(prev.text) ? "object" : "block"
  if (prev.type === "p") return prev.text === ":" ? "unknown" : OBJECT_AFTER_PUNCT.has(prev.text) ? "object" : "block"
  return "object"
}

/** Whether the `(` about to be pushed opens an `if` / `while` / `for` / `for await` / `with` header. */
function isHeaderParen(tokens) {
  const prev = tokens[tokens.length - 1]
  if (prev?.type !== "id") return false
  const before = tokens[tokens.length - 2]
  if (STATEMENT_HEADERS.has(prev.text)) return before?.text !== "."
  return prev.text === "await" && before?.text === "for"
}

/** How a `/` after `prev` reads: a regular expression (`re`), a division (`div`) or `either` (an undecidable closing bracket). */
function slashReading(prev) {
  if (prev === undefined) return "re"
  if (prev.type === "num" || prev.type === "str" || prev.type === "re") return "div"
  if (prev.type === "tpl") return prev.last ? "div" : "re"
  if (prev.type === "id") return REGEX_AFTER_WORD.has(prev.text) ? "re" : "div"
  if (prev.text === "]") return "div"
  if (prev.text === ")" || prev.text === "}") return prev.ends === "stmt" ? "re" : prev.ends === "expr" ? "div" : "either"
  return "re"
}

/** Pops the innermost `open` bracket (and anything left open above it) off `stack`; returns its kind, `unknown` when none is open. */
function closeBracket(stack, counts, open) {
  if (counts[open] === 0) return "unknown"
  for (;;) {
    const top = stack.pop()
    counts[top.open]--
    if (top.open === open) return top.kind
  }
}

/**
 * A small TypeScript lexer (the way `check-lean-axioms` lexes Lean, not a line regex): comments are dropped; string,
 * template (each chunk, nested `${ }` code re-lexed) and regular-expression literals, identifiers, numbers and
 * punctuation are tokens with their 1-based line. A template chunk token also carries `tid` (one id per template),
 * `first` and `last`; a closing `)` or `}` carries `ends` (`stmt`, `expr` or `unknown`).
 *
 * A `/` starts a regular expression unless the previous token ends an expression: an identifier that is not a keyword,
 * a number, a literal, `]`, a `)` that closes anything but an `if` / `while` / `for` / `with` header, or a `}` that
 * closes an object literal. A `}` that closes a block (a function, class or control-flow body) ends a statement, so a
 * `/` after it starts a regex. When the bracket cannot be classified (a `{` after `:`), the primary reading takes the
 * slash as a regex and a second reading, from that slash on, takes it as a division (see `alts`).
 *
 * Returns `{ tokens, alts, truncated, truncatedLine }`: the primary reading; one token list per undecidable slash
 * (at most MAX_FORKS; the next one sets `truncated` and its line); linear in the file for each reading.
 */
export function lexBoth(text) {
  const starts = [0]
  for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) starts.push(i + 1)
  const lineAt = (offset) => {
    let low = 0
    let high = starts.length - 1
    while (low < high) {
      const mid = (low + high + 1) >> 1
      if (starts[mid] <= offset) low = mid
      else high = mid - 1
    }
    return low + 1
  }
  const alts = []
  const result = { tokens: [], alts, truncated: false, truncatedLine: 0 }
  let templates = 0
  /** One reading of `text` from `begin`; only the primary reading (`canFork`) forks. */
  function reading(begin, canFork, seed) {
    const tokens = seed === undefined ? [] : [seed]
    const push = (type, start, end, extra) => tokens.push({ type, text: text.slice(start, end), line: lineAt(start), ...extra })
    /** Lexes code from `i`; with `untilBrace`, stops after the `}` that closes the enclosing `${`. */
    function code(i, untilBrace, depth) {
      const stack = []
      const counts = { "(": 0, "[": 0, "{": 0 }
      const open = (bracket, kind) => { stack.push({ open: bracket, kind }); counts[bracket]++ }
      while (i < text.length) {
        const c = text[i]
        const next = text[i + 1]
        if (c === "/" && next === "/") { while (i < text.length && text[i] !== "\n") i++; continue }
        if (c === "/" && next === "*") { const end = text.indexOf("*/", i + 2); i = end < 0 ? text.length : end + 2; continue }
        if (/\s/.test(c)) { i++; continue }
        if (c === '"' || c === "'") {
          let j = i + 1
          while (j < text.length && text[j] !== c && text[j] !== "\n") j += text[j] === "\\" ? 2 : 1
          push("str", i, Math.min(j + 1, text.length)); i = j + 1; continue
        }
        if (c === "`") { i = template(i, depth); continue }
        if (c === "/") {
          const how = slashReading(tokens[tokens.length - 1])
          let asRegex = how === "re"
          if (how === "either") {
            asRegex = canFork
            if (canFork && !untilBrace) {
              if (alts.length < MAX_FORKS) alts.push(reading(i + 1, false, { type: "p", text: "/" }))
              else if (!result.truncated) { result.truncated = true; result.truncatedLine = lineAt(i) }
            }
          }
          if (asRegex) {
            let j = i + 1
            let inClass = false
            while (j < text.length && text[j] !== "\n" && (inClass || text[j] !== "/")) {
              if (text[j] === "\\") j++
              else if (text[j] === "[") inClass = true
              else if (text[j] === "]") inClass = false
              j++
            }
            j++
            while (j < text.length && /[A-Za-z]/.test(text[j])) j++
            push("re", i, j); i = j; continue
          }
        }
        if (/[A-Za-z_$#]/.test(c)) { let j = i + 1; while (j < text.length && /[A-Za-z0-9_$]/.test(text[j])) j++; push("id", i, j); i = j; continue }
        if (/[0-9]/.test(c)) { let j = i + 1; while (j < text.length && /[0-9A-Za-z_.]/.test(text[j])) j++; push("num", i, j); i = j; continue }
        if (c === "}" && untilBrace && counts["{"] === 0) return i + 1
        if (c === "(") open("(", isHeaderParen(tokens) ? "header" : "expr")
        else if (c === "[") open("[", "expr")
        else if (c === "{") open("{", braceKind(tokens[tokens.length - 1]))
        const closed = c === ")" ? closeBracket(stack, counts, "(") : c === "]" ? closeBracket(stack, counts, "[") : c === "}" ? closeBracket(stack, counts, "{") : undefined
        push("p", i, i + 1, closed === undefined ? undefined : { ends: ENDS[closed] }); i++
      }
      return i
    }
    /** Lexes a template literal starting at its backtick; returns the index after the closing backtick. */
    function template(start, depth) {
      const tid = ++templates
      let i = start + 1
      let chunk = start
      let first = true
      while (i < text.length && text[i] !== "`") {
        if (text[i] === "\\") { i += 2; continue }
        if (text[i] === "$" && text[i + 1] === "{" && depth < MAX_TEMPLATE_DEPTH) {
          push("tpl", chunk, i, { tid, first, last: false })
          first = false
          i = code(i + 2, true, depth + 1)
          chunk = i
          continue
        }
        i++
      }
      push("tpl", chunk, Math.min(i + 1, text.length), { tid, first, last: true })
      return i + 1
    }
    code(begin, false, 0)
    return tokens
  }
  result.tokens = reading(0, true, undefined)
  return result
}

/** The tokens of the primary reading of `text` (see `lexBoth`). */
export function lex(text) {
  return lexBoth(text).tokens
}

const CLOSER = { "(": ")", "[": "]", "{": "}" }
const isLiteralStart = (token) => token !== undefined && (token.type === "str" || (token.type === "tpl" && token.first))
const isLiteralEnd = (token) => token !== undefined && (token.type === "str" || (token.type === "tpl" && token.last))
const isPunct = (token, text) => token !== undefined && token.type === "p" && token.text === text
/** The text a string token or a template chunk holds, without its delimiters. */
function inner(token) {
  let s = token.text
  if (token.type === "str") {
    if (s.length > 1 && s.endsWith(s[0])) s = s.slice(0, -1)
    return s.slice(1)
  }
  if (token.first) s = s.slice(1)
  if (token.last && s.endsWith("`")) s = s.slice(0, -1)
  return s
}

/**
 * The texts the code of one token list assembles from literal pieces, each `{ line, text, pieces }` (`pieces` are the
 * single string tokens and template chunks it is made of, `line` is the line of the first):
 * - a `+` chain of one or more literals: string and template literals joined, a template literal contributing its
 *   chunks across the substitutions (`` `lib:${p}es/` `` is `lib:es/`); any other operand (an identifier, a member or call
 *   chain, a parenthesised or indexed expression) is empty (`"x:" + kind + "es/"` is `x:es/`);
 * - `<literal>.concat(...)` (any number of times): the receiver and the literals of the arguments, joined;
 * - `[...].join(sep)`: the literals of each element, joined by the literal `sep` (no argument: `,`; a `sep` that is not a
 *   literal is empty).
 * Brackets are matched in one pass; nested groups are opaque.
 */
function assembledTexts(tokens) {
  const out = []
  const n = tokens.length
  const match = new Array(n).fill(-1)
  const openStack = []
  const chunksOf = new Map()
  tokens.forEach((token, i) => {
    if (token.type === "tpl") {
      const list = chunksOf.get(token.tid)
      if (list === undefined) chunksOf.set(token.tid, [i])
      else list.push(i)
    } else if (token.type === "p" && token.text in CLOSER) openStack.push(i)
    else if (token.type === "p" && openStack.length > 0 && CLOSER[tokens[openStack[openStack.length - 1]].text] === token.text) match[openStack.pop()] = i
  })
  const literalAt = (j) => {
    if (tokens[j].type === "str") return { parts: [inner(tokens[j])], next: j + 1 }
    const chunks = chunksOf.get(tokens[j].tid)
    return { parts: chunks.map((k) => inner(tokens[k])), next: chunks[chunks.length - 1] + 1 }
  }
  /** The literal pieces at the top level of tokens `[from, to)` (nested groups are skipped). */
  const literalsIn = (from, to) => {
    const parts = []
    for (let k = from; k < to; k++) {
      if (isLiteralStart(tokens[k])) { const lit = literalAt(k); parts.push(...lit.parts); k = lit.next - 1 }
      else if (tokens[k].type === "p" && tokens[k].text in CLOSER && match[k] >= 0) k = match[k]
    }
    return parts
  }
  /** The index after an operand that is not a literal (an identifier or number, a group, and `.name`, call and index suffixes), or -1. */
  const skipOperand = (j) => {
    const token = tokens[j]
    let k
    if (token === undefined) return -1
    if (token.type === "id" || token.type === "num") k = j + 1
    else if ((isPunct(token, "(") || isPunct(token, "[")) && match[j] >= 0) k = match[j] + 1
    else return -1
    for (;;) {
      if (isPunct(tokens[k], ".") && tokens[k + 1]?.type === "id") k += 2
      else if ((isPunct(tokens[k], "(") || isPunct(tokens[k], "[")) && match[k] >= 0) k = match[k] + 1
      else return k
    }
  }
  const isMemberCall = (j, name) => isPunct(tokens[j], ".") && tokens[j + 1]?.type === "id" && tokens[j + 1].text === name && isPunct(tokens[j + 2], "(") && match[j + 2] >= 0
  const record = (line, text, pieces) => out.push({ line, text, pieces })

  for (let i = 0; i < n; i++) {
    const token = tokens[i]
    if (isLiteralStart(token) && !(isPunct(tokens[i - 1], "+") && isLiteralEnd(tokens[i - 2]))) {
      const pieces = []
      let j = i
      for (;;) {
        if (isLiteralStart(tokens[j])) {
          const lit = literalAt(j)
          pieces.push(...lit.parts)
          j = lit.next
          while (isMemberCall(j, "concat")) { pieces.push(...literalsIn(j + 3, match[j + 2])); j = match[j + 2] + 1 }
        } else {
          const k = skipOperand(j)
          if (k < 0) break
          j = k
        }
        if (isPunct(tokens[j], "+")) j++
        else break
      }
      if (pieces.length > 1) record(token.line, pieces.join(""), pieces)
    }
    if (isPunct(token, "[") && match[i] >= 0 && isMemberCall(match[i] + 1, "join")) {
      const close = match[i]
      const call = close + 3
      const separatorParts = literalsIn(call + 1, match[call])
      const separator = match[call] === call + 1 ? "," : separatorParts.join("")
      const elements = []
      let from = i + 1
      for (let k = i + 1; k <= close; k++) {
        if (k === close || isPunct(tokens[k], ",")) { elements.push(literalsIn(from, k)); from = k + 1 }
        else if (tokens[k].type === "p" && tokens[k].text in CLOSER && match[k] >= 0) k = match[k]
      }
      if (elements.length > 1 && elements[elements.length - 1].length === 0 && isPunct(tokens[close - 1], ",")) elements.pop()
      record(token.line, elements.map((parts) => parts.join("")).join(separator), [...elements.flat(), ...separatorParts])
    }
  }
  return out
}

/** Rule (a): `file:line: rule` findings for one source file (repository-relative). */
export function idLiteralFindings(file, text) {
  if (!isPackageSource(file) || file.startsWith(BUILTINS_DIR)) return []
  const lexed = lexBoth(text)
  const found = []
  const seen = new Set()
  const report = (line, detail) => {
    const message = `${file}:${line}: id-literal: ${detail}`
    if (!seen.has(message)) { seen.add(message); found.push({ line, message }) }
  }
  const owners = "ids are parsed and spelled only by packages/tsir/src/builtins/ref.ts (builtinRef, builtinRefOfOrigin, constructorOriginName, constructorModelId, canonicalModelId)"
  // fail closed: the findings of every reading of an undecidable slash are reported
  for (const tokens of [lexed.tokens, ...lexed.alts]) {
    for (const token of tokens) {
      if (token.type !== "str" && token.type !== "tpl" && token.type !== "re") continue
      const fragment = ID_FRAGMENTS.find((candidate) => token.text.includes(candidate))
      if (fragment !== undefined) report(token.line, `\`${fragment}\` in code; ${owners}`)
    }
    for (const assembled of assembledTexts(tokens)) {
      const fragment = ID_FRAGMENTS.find((candidate) => assembled.text.includes(candidate) && !assembled.pieces.some((piece) => piece.includes(candidate)))
      if (fragment !== undefined) report(assembled.line, `\`${fragment}\` assembled from string pieces in code; ${owners}`)
    }
  }
  if (lexed.truncated) report(lexed.truncatedLine, `more than ${MAX_FORKS} slashes in this file are ambiguous between a regular expression and a division, so the gate cannot read it; reword the code around this slash (parenthesise the division, or put the regular expression in a const after a semicolon)`)
  return found.sort((a, b) => a.line - b.line).map((entry) => entry.message)
}

/** The module specifiers a file imports, re-exports, `import()`s or `require()`s, with their lines. */
function moduleSpecifiers(text) {
  const tokens = lex(text)
  const out = []
  const unquote = (token) => token.text.slice(1, -1)
  tokens.forEach((token, i) => {
    const prev = tokens[i - 1]
    const next = tokens[i + 1]
    const word = token.type === "id" ? token.text : ""
    if (word === "from" && next?.type === "str") out.push({ spec: unquote(next), line: next.line })
    else if (word === "import" && next?.type === "str") out.push({ spec: unquote(next), line: next.line })
    else if ((word === "import" || word === "require") && next?.text === "(" && tokens[i + 2]?.type === "str" && prev?.text !== ".") out.push({ spec: unquote(tokens[i + 2]), line: tokens[i + 2].line })
  })
  return out
}

/** Rule (c): `file:line: rule` findings for one file of `packages/tsir/src/builtins/**`. */
export function catalogueImportFindings(file, text) {
  if (!file.startsWith(BUILTINS_DIR) || !SOURCE.test(file)) return []
  return moduleSpecifiers(text)
    .filter(({ spec }) => spec.startsWith("node:") || spec === "typescript" || spec.startsWith("typescript/") || spec === "effect" || spec.startsWith("effect/") || spec.startsWith("@effect/"))
    .map(({ spec, line }) => `${file}:${line}: catalogue-import: imports "${spec}"; the catalogue is data: no node:, typescript or effect module`)
}

/** The `FORM_IDS` array of forms.ts: `[{ id, line }]`. */
export function parseFormIds(text) {
  const start = text.indexOf("FORM_IDS")
  const open = start < 0 ? -1 : text.indexOf("[", start)
  const close = open < 0 ? -1 : text.indexOf("] as const", open)
  if (close < 0) return []
  const out = []
  for (const match of text.slice(open, close).matchAll(/"([^"]+)"/g)) out.push({ id: match[1], line: lineOf(text, open + match.index) })
  return out
}

/** The lines of the section a source names: from its heading to the next heading of the same or a higher level. */
function sectionOf(text, heading) {
  const lines = text.split("\n")
  if (heading === null) return { first: 1, lines }
  const begin = lines.findIndex((line) => heading.test(line))
  if (begin < 0) return { first: 1, lines: [] }
  const level = /^#+/.exec(lines[begin])[0].length
  let end = lines.length
  for (let i = begin + 1; i < lines.length; i++) {
    const hashes = /^(#+)\s/.exec(lines[i])
    if (hashes !== null && hashes[1].length <= level) { end = i; break }
  }
  return { first: begin + 1, lines: lines.slice(begin, end) }
}

const backticked = (line) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1])
const FORM_SHAPE = /^([A-Z][A-Za-z0-9]*)\.([A-Za-z][A-Za-z0-9]*|<member>)(:[A-Za-z]+)?$/
const splitCells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|")
const isTableLine = (line) => /^\s*\|/.test(line)

/**
 * The backticked tokens of one spec section: `named` (every backticked token, placeholders expanded, for "is this
 * `FormId` named") and `claimed` (the call-form tokens: in a `Form` / `FormId`s table column, or a paragraph that
 * mentions call forms), each with its 1-based line.
 */
export function specTokens(section) {
  const named = []
  const claimed = []
  const expand = (token, rowMembers) => {
    if (!token.includes("<member>")) return [token]
    return rowMembers.map((member) => token.replace("<member>", member))
  }
  // paragraphs and tables
  let formColumns = null // column indexes of the current table that hold forms
  let paragraph = []
  const flush = () => {
    if (paragraph.length > 0 && /call forms?\b/i.test(paragraph.map((p) => p.text).join(" "))) {
      for (const { text, line } of paragraph) for (const token of backticked(text)) if (FORM_SHAPE.test(token)) claimed.push({ token, line })
    }
    paragraph = []
  }
  let header = null
  section.lines.forEach((text, index) => {
    const line = section.first + index
    if (isTableLine(text)) {
      flush()
      const cells = splitCells(text)
      if (header === null) {
        header = cells
        formColumns = cells.map((cell, i) => (/^\s*(?:`?FormId`?s?|Form)\s*$/.test(cell) ? i : -1)).filter((i) => i >= 0)
        for (const token of backticked(text)) named.push({ token, line })
        return
      }
      if (/^\s*:?-{2,}/.test(cells[0] ?? "")) return
      const members = backticked(cells[0] ?? "").filter((t) => /^[A-Za-z][A-Za-z0-9]*$/.test(t))
      cells.forEach((cell, i) => {
        for (const raw of backticked(cell)) {
          for (const token of expand(raw, members)) {
            named.push({ token, line })
            if (formColumns.includes(i) && FORM_SHAPE.test(raw)) claimed.push({ token, line })
          }
        }
      })
      return
    }
    header = null
    formColumns = null
    for (const token of backticked(text)) named.push({ token, line })
    if (text.trim() === "") flush()
    else paragraph.push({ text, line })
  })
  flush()
  return { named, claimed }
}

/**
 * Rule (b): both directions between `forms` (`parseFormIds`) and the spec sources (`[{ file, text, heading }]`);
 * a source whose text is `undefined` is reported missing.
 */
export function formSpecFindings(formsFile, forms, sources) {
  const out = []
  const ids = new Set(forms.map((f) => f.id))
  const owners = new Set(forms.map((f) => f.id.split(".")[0]))
  const named = new Set()
  const claimed = []
  for (const source of sources) {
    if (source.text === undefined) { out.push(`${source.file}:1: form-id: specification file is missing`); continue }
    const section = sectionOf(source.text, source.heading)
    if (section.lines.length === 0) { out.push(`${source.file}:1: form-id: the section the gate reads is missing`); continue }
    const tokens = specTokens(section)
    for (const { token } of tokens.named) named.add(token)
    for (const { token, line } of tokens.claimed) claimed.push({ file: source.file, token, line })
  }
  for (const { id, line } of forms) {
    if (!named.has(id)) out.push(`${formsFile}:${line}: form-id: FormId \`${id}\` is named in none of ${sources.map((s) => s.file).join(", ")}`)
  }
  for (const { file, token, line } of claimed) {
    const owner = token.split(".")[0]
    if (owners.has(owner) && !ids.has(token)) out.push(`${file}:${line}: form-id: \`${token}\` is a call form of the specification but not a FormId of ${formsFile}`)
  }
  return out
}

const walk = (root, dir) =>
  readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    if (["node_modules", ".lake", ".tmp", "dist"].includes(entry.name)) return []
    const rel = `${dir}/${entry.name}`
    return entry.isDirectory() ? walk(root, rel) : [rel]
  })

/** Every finding under `root` (a tree shaped like the repository). */
export function findAll(root) {
  const out = []
  const packagesDir = path.join(root, "packages")
  const files = existsSync(packagesDir)
    ? readdirSync(packagesDir, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(path.join(packagesDir, e.name, "src"))).flatMap((e) => walk(root, `packages/${e.name}/src`))
    : []
  for (const file of files.filter((f) => SOURCE.test(f)).sort()) {
    const text = readFileSync(path.join(root, file), "utf8")
    out.push(...idLiteralFindings(file, text), ...catalogueImportFindings(file, text))
  }
  const formsPath = path.join(root, FORMS_FILE)
  if (!existsSync(formsPath)) return [...out, `${FORMS_FILE}:1: form-id: FORM_IDS file is missing`]
  const forms = parseFormIds(readFileSync(formsPath, "utf8"))
  if (forms.length === 0) out.push(`${FORMS_FILE}:1: form-id: FORM_IDS was not found or is empty`)
  const sources = SPEC_SOURCES.map(({ file, heading }) => ({ file, heading, text: existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), "utf8") : undefined }))
  out.push(...formSpecFindings(FORMS_FILE, forms, sources))
  return out
}

/** In-memory samples: each rule is red on its plant and green on its clean counterpart. */
export function selfTest() {
  const failures = []
  const expect = (name, got, want) => { if (got !== want) failures.push(`${name}: expected ${want}, got ${got}`) }
  const A = "packages/front/src/x.ts"
  expect("a: x:es literal", idLiteralFindings(A, `const id = "x:es/Array#prototype.map"\n`).length > 0, true)
  expect("a: lib:es template", idLiteralFindings(A, "const id = `lib:es/${o}#${m}`\n").length > 0, true)
  expect("a: id grammar regex", idLiteralFindings(A, `const g = /^(lib|x):es\\/([A-Za-z]+)#/\n`).length, 1)
  expect("a: regex fragment", idLiteralFindings(A, `const r = /#prototype\\.(\\w+)$/\n`).length > 0, true)
  expect("a: constructor suffix test", idLiteralFindings(A, `id.endsWith("#constructor")\n`).length > 0, true)
  expect("a: prototype includes", idLiteralFindings(A, `id.includes("#prototype.")\n`).length > 0, true)
  expect("a: Array# fragment", idLiteralFindings(A, `const r = /^Array#/\n`).length > 0, true)
  expect("a: line numbers", idLiteralFindings(A, `const a = 1\nconst b = "lib:es/Math#max"\n`)[0]?.startsWith(`${A}:2:`), true)
  expect("a: line comment", idLiteralFindings(A, `// x:es/ObjectConstructor#keys\nconst a = 1\n`).length, 0)
  expect("a: block comment", idLiteralFindings(A, `/** \`lib:es/Math#max\` and #prototype */\nconst a = 1\n`).length, 0)
  expect("a: slash in string is not a comment", idLiteralFindings(A, `const u = "http://x"; const v = "lib:es/Math#max"\n`).length, 1)
  expect("a: pkg ids are not covered", idLiteralFindings(A, `const id = "pkg:effect/Effect#map"\n`).length, 0)
  expect("a: catalogue is exempt", idLiteralFindings("packages/tsir/src/builtins/ref.ts", `const g = /^(lib|x):es\\//; const s = "lib:es/"\n`).length, 0)
  expect("a: regex after an if header", idLiteralFindings(A, `if (ok) /^lib:es\\//.test(id)\n`).length, 1)
  expect("a: regex after a block", idLiteralFindings(A, `if (a) {\n  b()\n}\n/#prototype\\./.test(s)\n`).length, 1)
  expect("a: regex at the start of a template substitution", idLiteralFindings(A, "const s = `${/^x:es\\//.test(a) ? 1 : 2}`\n").length, 1)
  expect("a: a division is not a regex", idLiteralFindings(A, `const v = (a + b) / 2 // "lib:es/"\n`).length, 0)
  expect("a: a division after an object literal", idLiteralFindings(A, `const v = { a: 1 } / 2 // "lib:es/"\n`).length, 0)
  expect("a: id split by +", idLiteralFindings(A, `const id = "lib:" + kind + "es/"\n`).length, 1)
  expect("a: id split by a template substitution", idLiteralFindings(A, "const id = `x:${kind}es/`\n").length, 1)
  expect("a: id split by concat", idLiteralFindings(A, `const id = "lib:".concat("es/")\n`).length, 1)
  expect("a: id split by join", idLiteralFindings(A, `const id = ["x:", "es/"].join("")\n`).length, 1)
  expect("a: assembled line is the first piece", idLiteralFindings(A, `const id =\n  "lib:" +\n  "es/"\n`)[0]?.startsWith(`${A}:2:`), true)
  expect("a: harmless pieces", idLiteralFindings(A, `const m = "a" + "b" + ["c", "d"].join("-") + "lib:" + name\n`).length, 0)
  expect("a: assembled text is exempt in the catalogue", idLiteralFindings("packages/tsir/src/builtins/ref.ts", `const s = "lib:" + "es/"\n`).length, 0)
  expect("a: tests are not scanned", idLiteralFindings("packages/front/test/x.test.ts", `const id = "lib:es/Math#max"\n`).length, 0)
  const B = "packages/tsir/src/builtins/es/x.ts"
  expect("c: node import", catalogueImportFindings(B, `import { readFileSync } from "node:fs"\n`).length, 1)
  expect("c: typescript import", catalogueImportFindings(B, `import ts from "typescript"\n`).length, 1)
  expect("c: effect import", catalogueImportFindings(B, `import { Schema } from "effect"\nexport type { X } from "effect/Schema"\n`).length, 2)
  expect("c: @effect import", catalogueImportFindings(B, `import { Effect } from "@effect/platform"\n`).length, 1)
  expect("c: dynamic import", catalogueImportFindings(B, `const m = await import("node:path")\n`).length, 1)
  expect("c: relative import is clean", catalogueImportFindings(B, `import type { Origin } from "../../schema.ts"\n`).length, 0)
  expect("c: comment is clean", catalogueImportFindings(B, `// import ts from "typescript"\nconst effect = 1\n`).length, 0)
  expect("c: outside the catalogue", catalogueImportFindings("packages/tsir/src/schema.ts", `import { Schema } from "effect"\n`).length, 0)
  const forms = [{ id: "Array.map", line: 1 }, { id: "Array.map:idx", line: 2 }, { id: "Math.max", line: 3 }]
  const spec = [
    "# S", "", "### 6.3 Rows", "", "| Row | `FormId`s |", "| --- | --- |", "| `map` | `Array.<member>`, `Array.<member>:idx` |", "", "`Math.max` is a call form.", "", "## 7. Next", "", "`Array.bogus` is a call form.",
  ].join("\n")
  const sources = (text) => [{ file: "s.md", heading: /^###\s+6\.3\b/, text }]
  expect("b: green", formSpecFindings("forms.ts", forms, sources(spec)).length, 0)
  expect("b: a FormId the spec does not name", formSpecFindings("forms.ts", forms, sources(spec.replace("`Array.<member>:idx`", ""))).length, 1)
  expect("b: a spec form that is not a FormId", formSpecFindings("forms.ts", forms, sources(spec.replace("`Math.max` is", "`Math.max` and `Math.nope` are"))).length, 1)
  expect("b: text after the section is not read", formSpecFindings("forms.ts", forms, sources(spec)).length, 0)
  expect("b: missing source", formSpecFindings("forms.ts", forms, [{ file: "s.md", heading: null, text: undefined }]).length > 0, true)
  expect("b: parseFormIds", parseFormIds(`export const FORM_IDS = [\n  "A.b",\n  "A.c:d",\n] as const\n`).map((f) => `${f.id}@${f.line}`).join(), "A.b@2,A.c:d@3")
  return failures
}

/**
 * The command: returns the exit status; `io` receives the stdout / stderr lines (default: the console); `deps.selfTest`
 * (default the real `selfTest`) lets a test run the failure path of `--self-test`.
 */
export function main(argv, io = { out: (line) => console.log(line), err: (line) => console.error(line) }, deps = { selfTest }) {
  if (argv.includes("--self-test")) {
    const failures = deps.selfTest()
    for (const failure of failures) io.err(`check-builtin-ids: self-test: ${failure}`)
    if (failures.length === 0) io.out("check-builtin-ids: self-test ok")
    return failures.length === 0 ? 0 : 1
  }
  const rootIndex = argv.indexOf("--root")
  const root = rootIndex >= 0 ? path.resolve(argv[rootIndex + 1]) : path.resolve(import.meta.dirname, "..")
  const findings = findAll(root)
  if (findings.length === 0) {
    io.out("check-builtin-ids: ok (ids are parsed only by packages/tsir/src/builtins; every FormId is named by the specifications and no spec form is unknown)")
    return 0
  }
  for (const finding of findings) io.err(`check-builtin-ids: ${finding}`)
  io.err(`check-builtin-ids: ${findings.length} finding(s)`)
  return 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2))
