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
 *     Covered spellings, beyond one literal holding the fragment (T-BLT-27, T-BLT-28):
 *     - a regular expression literal after a statement header `)` (`if (ok) /^lib:es\//.test(id)`, `while`, `for`,
 *       `for await`, `with`) and after a block `}` (a function, class or control-flow body), which the lexer tells
 *       from a division (`(a + b) / 2`, `xs[i] / 2`, `{ a: 1 }.a / 2`, `` `${a}` / 2 ``) by what the bracket closed;
 *     - a slash after a postfix `!`, `++` or `--` that follows an expression on the same line (`b! / 2`, `x++ / 2`,
 *       `f()! / 2`, `vals[0]! / vals[1]!`) is a division, which the lexer tells from a prefix operator before a regular
 *       expression (`!/^lib:es\//.test(s)`, `if (ok) !/x:es\//.test(s)`, `x = !/re/`, and `x\n++/re/`, `x\n!/re/` where the
 *       line break ends the statement) by the token before the operator and its line; `!=` and `!==` are not postfix;
 *     - text assembled from pieces, each reported as "assembled" at the line of its first piece: a `+` chain of string
 *       and template literals (an operand that is not a literal reads as empty: `"x:" + kind + "es/"` is `x:es/`), a
 *       template literal's chunks across its substitutions (`` `lib:${p}es/` ``), `"lib:".concat("es/")` (any number of
 *       `.concat`s) and `["x:", "es/"].join("")` (a separator that is not a literal reads as empty);
 *     - the same text assembled through a parenthesised group (`("x:" + kind) + "es/"`, `"x:" + (kind + "es/")`,
 *       `("lib:") + ("es/")`, `("lib:").concat("es/")`), an indexed array (`"lib:" + ["es/"][0]`: the indexed element
 *       when the index is a number, every element otherwise; an array added to a string or `.join`ed reads as its
 *       elements joined), a literal or a chain inside a template substitution (`` `${"lib:"}${"es/"}` ``,
 *       `` `#${"constructor"}` ``; a substitution holding an identifier or a call reads as empty) and a conditional or
 *       logical operand (`(c ? "x:" : "y:") + "es/"`, `(x || "lib:") + "es/"`: every branch is one reading, the condition
 *       before a `?` is not a value), to any depth up to 64 levels and 64 readings at once; a chain nested deeper or
 *       reading more ways is itself a finding, not a hang.
 *     Closed residue (stated, not hidden):
 *     - a `/` after a `)` or `}` the lexer cannot classify (a `{` after `:`, which is `case 1: {` or an object value, an
 *       unbalanced bracket) is read BOTH ways, as a regular expression and, from that slash on, as a division, and a
 *       fragment found in either reading is reported (fail closed: a false red is fixed by rewording; a false green is
 *       the bug). More than 16 such slashes in one file is itself a finding, not a hang. An undecided slash inside a
 *       template substitution is read as a regular expression only.
 *     - operands the reader does not read, each pinned green by a test: a call's arguments (`"lib:" + f("es/")`), the
 *       result of a method (`"lib:" + g("es/").trim()`, `"lib:".trim() + "es/"`), a spread (`"lib:" + [..."es/"]`), a
 *       property read from an object literal (`"lib:" + { k: "es/" }.k`) and a literal held by a name
 *       (`const a = "es/"; "lib:" + a`: values read from other statements or modules).
 *     - outside the gate's reach (it catches the idiom, not an adversary): `String.fromCharCode`, `.split().reverse()`,
 *       character arithmetic, `eval`-built text, `s += "es/"` across statements, and other string methods on a literal.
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

/** The operators that are postfix after an expression and prefix elsewhere (`!` is the non-null assertion; `++` and `--` are one token each). */
const POSTFIX_OPERATORS = new Set(["!", "++", "--"])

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

/**
 * How a `/` placed right after `tokens[k]` reads (`slashReading` of that token, looking through postfix operators).
 * A `!`, `++` or `--` is postfix when it follows, on the same line, a token that ends an expression, and then the slash
 * reads as that token's slash does (`b! / 2`, `x++ / 2`, `f()! / 2`: a division); on a new line (`x\n++/re/`, `x\n!/re/`: the
 * parser starts a new statement, TypeScript included) or after a token that does not end an expression (`if (ok) !/re/`,
 * `x = !/re/`, `a, !/re/`) it is a prefix operator, and a prefix operator is followed by an operand: a regex. The walk
 * back over a run of operators (`a!! / 2`) crosses each operator once.
 */
function slashAfter(tokens, k) {
  let m = k
  while (m >= 0 && tokens[m].type === "p" && POSTFIX_OPERATORS.has(tokens[m].text)) {
    if (tokens[m].nl === true || m === 0) return "re"
    m--
  }
  return slashReading(tokens[m])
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
    /** The line the previous token ends on (0 before the first); a token on a later line carries `nl`. */
    let endLine = seed === undefined ? 0 : lineAt(begin - 1)
    const push = (type, start, end, extra) => {
      const line = lineAt(start)
      const token = { type, text: text.slice(start, end), line, ...extra }
      if (endLine > 0 && line > endLine) token.nl = true
      endLine = type === "tpl" || type === "str" ? lineAt(Math.max(start, end - 1)) : line
      tokens.push(token)
    }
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
          const how = slashAfter(tokens, tokens.length - 1)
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
        if ((c === "+" || c === "-") && next === c) { push("p", i, i + 2); i += 2; continue }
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
const isPunct = (token, text) => token !== undefined && token.type === "p" && token.text === text
/** The tokens that end one value of an expression inside a group, an array or a substitution: `a ? b : c`, `a || b`, `a, b`. */
const VALUE_SEPARATORS = new Set(["?", ":", "|", "&", ","])
/** A group, array, argument list or substitution nested deeper than this is not read; the file gets a finding instead (the reader recurses once per level). */
export const MAX_NEST = 64
/** A chain that reads more than this many ways at once (every conditional operand doubles them) is not read; the file gets a finding instead. */
export const MAX_READINGS = 64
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
 * The texts the code of one token list assembles from literal pieces. Each is `{ chain, line, text, pieces }` (`chain`
 * is the token the chain starts at, shared by the readings of one chain; `pieces` are the single string tokens and
 * template chunks it is made of, `line` is the line of the first), or `{ line, unreadable }`
 * for an expression the reader gave up on (nested deeper than MAX_NEST, or read more than MAX_READINGS ways).
 *
 * A chain is operands joined by `+`; it starts at any operand that is not itself a later operand of a chain read from
 * further left. An operand reads as:
 * - a string or template literal: its text; a template contributes its chunks and, between them, what its substitutions
 *   read as (`` `lib:${"es/"}` `` is `lib:es/`; a substitution holding an identifier or a call reads as empty);
 *   `<literal>.concat(...)` (any number of times) appends the arguments;
 * - a parenthesised group: what its content reads as. The content is a list of values separated by `?`, `:`, `||`, `&&`,
 *   `??`, `,`; each value is itself a chain, and every value is one way the group reads (so `(c ? "x:" : "y:") + "es/"`
 *   is `x:es/` and `y:es/`); the condition before a `?` is not a value;
 * - an array literal: followed by an index `[i]`, the indexed element when `i` is a number, every element otherwise
 *   (the index is not evaluated); followed by `.join(sep)`, its elements joined by `sep` (no argument: `,`; a `sep` that
 *   is not a literal reads as empty); alone, its elements joined by `,` (an array added to a string);
 * - anything else (an identifier, a number, a call, a member or a group with any other suffix, an object literal): empty,
 *   and the chain goes on after it (`"x:" + kind + "es/"` is `x:es/`).
 * A chain with at least two pieces is recorded once for each way it reads. Brackets are matched in one pass.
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
  const unreadable = new Set()
  /** One way an expression reads: the pieces, in order, and the line of the first. */
  const blank = () => ({ p: [], line: 0 })
  const piece = (text, line) => ({ p: [text], line })
  const append = (a, b) => {
    if (a.p.length === 0) a.line = b.line
    for (const text of b.p) a.p.push(text)
  }
  /** Every reading of `a` followed by every reading of `b`; the readings of `a` are extended in place when `b` reads one way. Only a product of two or more readings with two or more is bounded (by MAX_READINGS); one reading times a long table is not. */
  const cross = (a, b, line) => {
    if (b.length === 1) { for (const r of a) append(r, b[0]); return a }
    if (a.length === 1 && a[0].p.length === 0) return b
    let list = b
    if (a.length > 1 && a.length * b.length > MAX_READINGS) { unreadable.add(line); list = b.slice(0, Math.max(1, Math.floor(MAX_READINGS / a.length))) }
    if (list.length === 1) { for (const r of a) append(r, list[0]); return a }
    const product = []
    for (const r of a) for (const q of list) { const c = { p: r.p.slice(), line: r.line }; append(c, q); product.push(c) }
    return product
  }
  const isMemberCall = (j, name) => isPunct(tokens[j], ".") && tokens[j + 1]?.type === "id" && tokens[j + 1].text === name && isPunct(tokens[j + 2], "(") && match[j + 2] >= 0
  /** The index after the `.name`, call and index suffixes that start at `k`. */
  const suffixEnd = (k) => {
    for (;;) {
      if (isPunct(tokens[k], ".") && tokens[k + 1]?.type === "id") k += 2
      else if ((isPunct(tokens[k], "(") || isPunct(tokens[k], "[")) && match[k] >= 0) k = match[k] + 1
      else return k
    }
  }
  /** The index to continue from after a bracket or template at `k` (a bracket jumps to its closer, a template to its last chunk), or `k` itself. */
  const skipNested = (k) => {
    const token = tokens[k]
    if (token.type === "p" && token.text in CLOSER && match[k] >= 0) return match[k]
    if (token.type === "tpl" && token.first) return chunksOf.get(token.tid)[chunksOf.get(token.tid).length - 1]
    return k
  }
  /** The `[from, to)` ranges of the comma-separated elements of an array or argument list (a trailing comma adds none). */
  const elementsOf = (from, to) => {
    const ranges = []
    let start = from
    for (let k = from; k < to; k++) {
      if (isPunct(tokens[k], ",")) { ranges.push([start, k]); start = k + 1 } else k = skipNested(k)
    }
    ranges.push([start, to])
    if (ranges.length > 1 && start === to) ranges.pop()
    return ranges
  }

  /** The ways the expression in `[from, to)` reads: one for each of its values (see the header). */
  function readContent(from, to, depth, line) {
    if (depth > MAX_NEST) { unreadable.add(line); return [blank()] }
    const result = []
    const seen = new Set()
    const take = (start, end, condition) => {
      if (condition) return
      for (const r of readChain(start, end, depth, undefined)) {
        const key = r.p.join("\u0000")
        if (!seen.has(key)) { seen.add(key); result.push(r) }
      }
    }
    let start = from
    for (let k = from; k < to; k++) {
      const token = tokens[k]
      if (token.type === "p" && VALUE_SEPARATORS.has(token.text)) { take(start, k, token.text === "?"); start = k + 1 } else k = skipNested(k)
    }
    take(start, to, false)
    return result.length === 0 ? [blank()] : result
  }
  /** The ways the chain that starts at `from` reads (it stops before `limit` or at the first token that is not an operand or a `+`). */
  function readChain(from, limit, depth, covered) {
    let alts = [blank()]
    let k = from
    while (k < limit) {
      const op = readOperand(k, depth)
      if (op === null) break
      if (covered !== undefined && k > from) covered[k] = 1
      alts = cross(alts, op.alts, tokens[k].line)
      k = op.next
      if (k < limit && isPunct(tokens[k], "+")) k++
      else break
    }
    return alts
  }
  /** The ways a template chunk list reads: the chunks with what each substitution reads between them. */
  function readTemplate(j, depth) {
    const chunks = chunksOf.get(tokens[j].tid)
    const line = tokens[j].line
    let alts = [piece(inner(tokens[chunks[0]]), tokens[chunks[0]].line)]
    for (let c = 1; c < chunks.length; c++) {
      alts = cross(alts, readContent(chunks[c - 1] + 1, chunks[c], depth + 1, line), line)
      alts = cross(alts, [piece(inner(tokens[chunks[c]]), tokens[chunks[c]].line)], line)
    }
    return { alts, next: chunks[chunks.length - 1] + 1 }
  }
  /** Appends the arguments of a call (`from`, `to` are the tokens inside the parentheses) to every reading. */
  function readArguments(from, to, depth, line) {
    let alts = [blank()]
    for (const [a, b] of elementsOf(from, to)) alts = cross(alts, readContent(a, b, depth + 1, line), line)
    return alts
  }
  /** The elements of the array literal at `open`, joined by the separator readings `sep`. */
  function joinElements(open, sep, depth, line) {
    const ranges = elementsOf(open + 1, match[open])
    let alts = readContent(ranges[0][0], ranges[0][1], depth + 1, line)
    for (let r = 1; r < ranges.length; r++) {
      alts = cross(alts, sep, line)
      alts = cross(alts, readContent(ranges[r][0], ranges[r][1], depth + 1, line), line)
    }
    return alts
  }
  /** `[...][i]`: the element a literal number picks, every element otherwise. */
  function indexElements(open, indexOpen, depth, line) {
    const ranges = elementsOf(open + 1, match[open])
    const index = tokens[indexOpen + 1]
    if (match[indexOpen] === indexOpen + 2 && index.type === "num" && /^\d+$/.test(index.text)) {
      const range = ranges[Number(index.text)]
      return range === undefined ? [blank()] : readContent(range[0], range[1], depth + 1, line)
    }
    const alts = []
    for (const [a, b] of ranges) alts.push(...readContent(a, b, depth + 1, line))
    return alts
  }
  /** The operand at `j`: `{ alts, next }` (the readings and the index after it), or null when `j` starts no operand. */
  function readOperand(j, depth) {
    const token = tokens[j]
    if (token === undefined) return null
    const line = token.line
    if (isLiteralStart(token) || (isPunct(token, "(") && match[j] >= 0)) {
      let alts
      let k
      if (isLiteralStart(token)) {
        if (token.type === "str") { alts = [piece(inner(token), line)]; k = j + 1 } else { const t = readTemplate(j, depth); alts = t.alts; k = t.next }
      } else { alts = readContent(j + 1, match[j], depth + 1, line); k = match[j] + 1 }
      while (isMemberCall(k, "concat")) { alts = cross(alts, readArguments(k + 3, match[k + 2], depth, line), line); k = match[k + 2] + 1 }
      const end = suffixEnd(k)
      return end === k ? { alts, next: k } : { alts: [blank()], next: end }
    }
    if (isPunct(token, "[") && match[j] >= 0) {
      const close = match[j]
      let alts
      let k = close + 1
      if (isPunct(tokens[k], "[") && match[k] >= 0) { alts = indexElements(j, k, depth, line); k = match[k] + 1 }
      else if (isMemberCall(k, "join")) {
        const call = k + 2
        const sep = match[call] === call + 1 ? [piece(",", line)] : readContent(call + 1, match[call], depth + 1, line)
        alts = joinElements(j, sep, depth, line)
        k = match[call] + 1
      } else alts = joinElements(j, [piece(",", line)], depth, line)
      const end = suffixEnd(k)
      return end === k ? { alts, next: k } : { alts: [blank()], next: end }
    }
    if (token.type === "id" || token.type === "num") return { alts: [blank()], next: suffixEnd(j + 1) }
    return null
  }

  /** Whether a `(` or `[` at `i` stands where an operand can start (not as a call or an index of the token before it). */
  const operandPosition = (i) => i === 0 || slashAfter(tokens, i - 1) !== "div" || (tokens[i - 1].type === "id" && tokens[i - 1].text === "default")
  /**
   * Whether a chain can start at token `i`: a literal, a group or an array in operand position (or an array that is
   * `.join`ed). An operand that reads as empty (a name, a call) starts none: the chain after it is read from its next
   * operand that holds a piece, and the pieces before it are read from its own start.
   */
  const startsChain = (i) => {
    const token = tokens[i]
    if (isLiteralStart(token)) return true
    if (isPunct(token, "(")) return match[i] >= 0 && operandPosition(i)
    if (isPunct(token, "[")) return match[i] >= 0 && (operandPosition(i) || isMemberCall(match[i] + 1, "join"))
    return false
  }
  const covered = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    if (covered[i] === 1 || !startsChain(i)) continue
    for (const r of readChain(i, n, 0, covered)) if (r.p.length > 1) out.push({ chain: i, line: r.line, text: r.p.join(""), pieces: r.p })
  }
  for (const line of unreadable) out.push({ line, unreadable: true })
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
    const chains = new Set()
    for (const assembled of assembledTexts(tokens)) {
      if (assembled.unreadable === true) { report(assembled.line, `an expression here nests more than ${MAX_NEST} levels or reads more than ${MAX_READINGS} ways, so the gate cannot read the text it assembles; split it into smaller statements`); continue }
      if (chains.has(assembled.chain)) continue
      const fragment = ID_FRAGMENTS.find((candidate) => assembled.text.includes(candidate) && !assembled.pieces.some((piece) => piece.includes(candidate)))
      if (fragment !== undefined) { chains.add(assembled.chain); report(assembled.line, `\`${fragment}\` assembled from string pieces in code; ${owners}`) }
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
  expect("a: a slash after a postfix ! is a division", idLiteralFindings(A, `const v = b! / 2 + "x/y" + "lib:es/m"\n`).length, 1)
  expect("a: a slash after a postfix ++ is a division", idLiteralFindings(A, `const v = x++ / 2 + "a/b" + "x:es/c"\n`).length, 1)
  expect("a: a division after a postfix operator is not a regex", idLiteralFindings(A, `const v = a! / b!, w = i-- / 2 // "lib:es/"\n`).length, 0)
  expect("a: a regex after a prefix ! stays a regex", idLiteralFindings(A, `if (ok) !/^lib:es\\//.test(s)\n`).length, 1)
  expect("a: a regex after ++ on a new line stays a regex", idLiteralFindings(A, `x\n++/^x:es\\//.test(y)\n`).length, 1)
  expect("a: id split through a group", idLiteralFindings(A, `const id = ("x:" + kind) + "es/"\n`).length, 1)
  expect("a: an unrelated group", idLiteralFindings(A, `const id = "a" + (b + "c")\n`).length, 0)
  expect("a: id split through an indexed array", idLiteralFindings(A, `const id = "lib:" + ["es/"][0]\n`).length, 1)
  expect("a: the indexed element only", idLiteralFindings(A, `const id = "lib:" + ["x:", "es/"][0]\n`).length, 0)
  expect("a: id split through template substitutions", idLiteralFindings(A, "const id = `${\"lib:\"}${\"es/\"}`\n").length, 1)
  expect("a: a substitution that holds a name", idLiteralFindings(A, "const id = `${name}es/`\n").length, 0)
  expect("a: id split through a conditional", idLiteralFindings(A, `const id = (c ? "x:" : "y:") + "es/"\n`).length, 1)
  expect("a: a call's arguments are not read", idLiteralFindings(A, `const id = "lib:" + f("es/")\n`).length, 0)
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
