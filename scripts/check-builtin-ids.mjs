#!/usr/bin/env node
/**
 * The built-in id gate (T-BLT-09, D-03 "Consequences", D-10 §2; check step 83).
 *
 * `packages/tsir/src/builtins/ref.ts` is the only parser and speller of `lib:es/…` / `x:es/…` ids. Four rules keep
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
 *     - an operand read through its prefix operators (`!`, `~`, `-`, `+`, `++`, `--`, `typeof`, `void`, `delete`, `await`,
 *       `new`), its suffixes (`.name`, `?.name`, `?.[i]`, `[i]`, `(..)`, a postfix `!`, `++`, `--`, a template tag) and the
 *       `*`, `/`, `%`, `**` that bind tighter than `+`: it reads as empty and the chain goes on, so `"lib:" + kind! + "es/"`,
 *       `"lib:" + -x + "es/"`, `"lib:" + typeof x + "es/"`, `"lib:" + new Foo() + "es/"`, `"lib:" + x?.y + "es/"` and
 *       `"lib:" + x * 2 + "es/"` all assemble `lib:es/`; an operator of lower precedence (`-`, `<`, `==`, `&&`, `?:`, `,`,
 *       `=`) ends the chain;
 *     - a word after `.` or `?.` is a property name, whatever the word is: `o.in / 2`, `a?.return / 2`, `o.default / 2` and
 *       `o.if (x) / 2` open no regular expression, header or object literal; `export default /re/` is a regular expression;
 *     - a `function` or `class` that is an expression (`x = function () {} / 2`, `x = class {} / 2`, `f(function () {} / 2)`,
 *       `return class {} / 2`) ends an expression, so a slash after its body divides; one that begins a statement or follows
 *       `export default` ends a statement, so a slash after it opens a regular expression (`async function () {}` then a
 *       line that starts with one): the lexer tells them by the token before the keyword;
 *     - the same text assembled through a parenthesised group (`("x:" + kind) + "es/"`, `"x:" + (kind + "es/")`,
 *       `("lib:") + ("es/")`, `("lib:").concat("es/")`), an indexed array (`"lib:" + ["es/"][0]`: the indexed element
 *       when the index is a number, every element otherwise; an array added to a string or `.join`ed reads as its
 *       elements joined), a literal or a chain inside a template substitution (`` `${"lib:"}${"es/"}` ``,
 *       `` `#${"constructor"}` ``; a substitution holding an identifier or a call reads as empty) and a conditional or
 *       logical operand (`(c ? "x:" : "y:") + "es/"`, `(x || "lib:") + "es/"`: every branch is one reading, the condition
 *       before a `?` is not a value), to any depth up to 64 levels and with any number of conditional values (the readings
 *       of an expression are a set of matcher states over the id fragments, so their number never matters); a chain nested
 *       deeper than 64 levels is itself a finding, not a hang.
 *     Closed residue (stated, not hidden):
 *     - a `/` after a `)` or `}` the lexer cannot classify (a `{` after `:`, which is `case 1: {` or an object value, the
 *       body of a function or class after a `:`, an unbalanced bracket) is read BOTH ways, as a regular expression and, from
 *       that slash on, as a division, and a fragment found in either reading is reported (fail closed: a false red is fixed by
 *       rewording; a false green is the bug). More than 16 such slashes in one file is itself a finding, not a hang. An
 *       undecided slash inside a template substitution is read as a regular expression only.
 *     - the words yield, await and of used as plain identifiers (a script, never a module): `yield / 2`, `await / 2` and
 *       `of / 2` are read as keywords, so the slash opens a regular expression; in a module, a generator, an async function
 *       and a for-of head they are keywords.
 *     - operands the reader does not read, each pinned green by a test: a call's arguments (`"lib:" + f("es/")`), the
 *       result of a method (`"lib:" + g("es/").trim()`, `"lib:".trim() + "es/"`), a spread (`"lib:" + [..."es/"]`), a
 *       property read from an object literal (`"lib:" + { k: "es/" }.k`) and a literal held by a name
 *       (`const a = "es/"; "lib:" + a`: values read from other statements or modules).
 *     - outside the gate's reach (it catches the idiom, not an adversary): `String.fromCharCode`, `.split().reverse()`,
 *       character arithmetic, `eval`-built text, `s += "es/"` across statements, and other string methods on a literal.
 *     The assembled-text check does not run inside `packages/tsir/src/builtins/**`, which spells ids on purpose.
 * (b) `form-id`: `FORM_IDS` (`packages/tsir/src/builtins/forms.ts`) and the specifications agree both ways. Every
 *     `FormId` is named in backticks in EL-COMP-014 §6.3, EL-COMP-015, EL-COMP-012 §6 or EL-COMP-006 §4 (the `Number`
 *     predicates, T-P2-26) (`Array.<member>[:variant]`
 *     in a table row stands for each backticked member name of that row's first cell); every backticked token of
 *     those texts that is a call form (a token shaped `<Owner>.<member>[:variant]` whose owner has a `FormId`, in
 *     a `Form` / `FormId`s table column or in a paragraph about "call form"s) is a `FormId`.
 * (c) `catalogue-import`: `packages/tsir/src/builtins/**` imports no `node:` module, no `typescript` and no
 *     `effect` / `@effect/*` module: the catalogue is data both the front end and the translator read.
 * (d) `owner-alias` (T-TRK-49, C03.3): `ref.ts` canonicalises the owner, so a `BuiltinRef.owner` is never `ReadonlyArray`,
 *     `ReadonlyMap`, `ReadonlySet`, `<Name>Constructor`, `CallableFunction` or `NewableFunction`, and code that handles one of
 *     those spellings again is dead. No `packages/*` source file outside `packages/tsir/src/builtins/**` holds, in code:
 *     - an `==`, `!=`, `===` or `!==` between a string literal that spells one of them and an expression that ends in the name
 *       `owner` (`call.ref.owner !== "ReadonlyMap"`, `"ReadonlyMap" === ref?.owner`, a destructured `owner === "MapConstructor"`),
 *       or a `case` of a `switch` over such an expression;
 *     - a string or template literal that is a `"<Owner>#<member>"` key with such an owner (`"ReadonlyMap#get"`,
 *       `` `ReadonlyMap#${member}` ``). A sentence that only mentions one (`"ReadonlyMap#get is refused"`) is not a key.
 *     Not covered, each pinned green by a test: a comparison of any other name (the type mapper's `refName === "ReadonlyMap"` is
 *     about a checker type, `ref.spelledOwner === "ObjectConstructor"` asks for the spelling); a membership test
 *     (`["ReadonlyMap"].includes(ref.owner)`, a `Set` or an object keyed by owners); a regular expression; an `owner` in
 *     parentheses, behind a cast or read as `ref["owner"]`; and a spelling held by a name.
 *
 * Usage:
 *   node scripts/check-builtin-ids.mjs              exit 0 clean, 1 findings
 *   node scripts/check-builtin-ids.mjs --self-test  run rules (a)-(d) on in-memory samples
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
  { file: "spec/components/006-jsnum-semantics.md", heading: /^##\s+4\.\s/ },
]
const BUILTINS_DIR = "packages/tsir/src/builtins/"
const SOURCE = /\.(?:ts|mts|tsx)$/
const ID_FRAGMENTS = ["lib:es/", "x:es/", ":es/", ":es\\/", "#prototype", "#constructor", "Array#"]

const isPackageSource = (file) => /^packages\/[^/]+\/src\//.test(file) && SOURCE.test(file) && !file.endsWith(".d.ts")
const lineOf = (text, offset) => text.slice(0, offset).split("\n").length

const REGEX_AFTER_WORD = new Set(["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do", "yield", "await", "instanceof", "default"])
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

/**
 * Whether the word at `tokens[k]` is a property name: it follows a single `.` (`o.in`, `o?.in`: the `?` is a token of its own),
 * whatever the word is. Three dots are a spread, whose operand is an expression (`[...in / 2]`), so they do not count.
 */
function isPropName(tokens, k) {
  const dot = tokens[k - 1]
  if (dot === undefined || dot.type !== "p" || dot.text !== ".") return false
  const before = tokens[k - 2]
  return !(before !== undefined && before.type === "p" && before.text === ".")
}

/** What a `{` opens, from the tokens before it: a `block`, an `object` literal, or `unknown` (after `:`: `case 1: {` or `{ k: {`). */
function braceKind(tokens) {
  const prev = tokens[tokens.length - 1]
  if (prev === undefined) return "block"
  if (prev.type === "id") return !isPropName(tokens, tokens.length - 1) && OBJECT_AFTER_WORD.has(prev.text) ? "object" : "block"
  if (prev.type === "p") return prev.text === ":" ? "unknown" : OBJECT_AFTER_PUNCT.has(prev.text) ? "object" : "block"
  return "object"
}

/** Whether the `(` about to be pushed opens an `if` / `while` / `for` / `for await` / `with` header. */
function isHeaderParen(tokens) {
  const prev = tokens[tokens.length - 1]
  if (prev?.type !== "id") return false
  if (isPropName(tokens, tokens.length - 1)) return false
  const before = tokens[tokens.length - 2]
  if (STATEMENT_HEADERS.has(prev.text)) return true
  return prev.text === "await" && before?.text === "for"
}

/** Punctuation after which a `function` or `class` keyword begins a statement, and the words after which it is an expression. */
const STATEMENT_END_PUNCT = new Set([";", "{", "}", ")", "]"])
const EXPRESSION_BEFORE_FUNCTION = new Set(["return", "typeof", "void", "delete", "throw", "new", "await", "yield", "in", "of", "instanceof", "case", "extends"])
/** A word before a `{` that makes it a type literal or a type argument, not the body of a function or class. */
const NOT_A_BODY_WORD = new Set(["extends", "implements", "keyof", "typeof", "infer", "is", "as", "satisfies", "in", "new", "unique", "readonly"])

/** Where the `function` or `class` keyword at `tokens[k]` stands: `decl` (it begins a statement), `expr` (an operand), or `unknown` (after `:`). */
function functionPosition(tokens, k) {
  let p = k - 1
  if (tokens[p]?.type === "id" && tokens[p].text === "async" && !isPropName(tokens, p)) p--
  const prev = tokens[p]
  if (prev === undefined) return "decl"
  if (prev.type === "p") return prev.text === ":" ? "unknown" : STATEMENT_END_PUNCT.has(prev.text) ? "decl" : "expr"
  if (prev.type === "id") return !isPropName(tokens, p) && EXPRESSION_BEFORE_FUNCTION.has(prev.text) ? "expr" : "decl"
  return "decl"
}

/** Whether a `{` after `prev` can open the body of a function or class (not a type literal, not a type argument). */
function isBodyBrace(prev) {
  if (prev === undefined) return false
  if (prev.type === "p") return prev.text === ")" || prev.text === ">" || prev.text === "]" || prev.text === "}"
  return prev.type === "id" && !NOT_A_BODY_WORD.has(prev.text)
}

/** The operators that are postfix after an expression and prefix elsewhere (`!` is the non-null assertion; `++` and `--` are one token each). */
const POSTFIX_OPERATORS = new Set(["!", "++", "--"])

/** How a `/` after `tokens[k]` reads: a regular expression (`re`), a division (`div`) or `either` (an undecidable closing bracket). */
function slashReading(tokens, k) {
  const prev = tokens[k]
  if (prev === undefined) return "re"
  if (prev.type === "num" || prev.type === "str" || prev.type === "re") return "div"
  if (prev.type === "tpl") return prev.last ? "div" : "re"
  if (prev.type === "id") return !isPropName(tokens, k) && REGEX_AFTER_WORD.has(prev.text) ? "re" : "div"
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
  return slashReading(tokens, m)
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
      /** The `function` or `class` expression whose body `{` has not been seen yet: the stack depth it stands at and what its `}` ends. */
      let pending = null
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
        if (/[A-Za-z_$#]/.test(c)) {
          let j = i + 1
          while (j < text.length && /[A-Za-z0-9_$]/.test(text[j])) j++
          push("id", i, j)
          // a `function` or `class` that is not a declaration is an operand: its `}` ends an expression, so a `/` after it divides
          const word = text.slice(i, j)
          if ((word === "function" || word === "class") && !isPropName(tokens, tokens.length - 1)) {
            const where = functionPosition(tokens, tokens.length - 1)
            if (where !== "decl") pending = { depth: stack.length, kind: where === "expr" ? "object" : "unknown" }
          }
          i = j
          continue
        }
        if (/[0-9]/.test(c)) { let j = i + 1; while (j < text.length && /[0-9A-Za-z_.]/.test(text[j])) j++; push("num", i, j); i = j; continue }
        if (c === "}" && untilBrace && counts["{"] === 0) return i + 1
        if ((c === "+" || c === "-") && next === c) { push("p", i, i + 2); i += 2; continue }
        if (c === "(") open("(", isHeaderParen(tokens) ? "header" : "expr")
        else if (c === "[") open("[", "expr")
        else if (c === "{") {
          let kind = braceKind(tokens)
          if (pending !== null && stack.length === pending.depth && isBodyBrace(tokens[tokens.length - 1])) { kind = pending.kind; pending = null }
          open("{", kind)
        }
        const closed = c === ")" ? closeBracket(stack, counts, "(") : c === "]" ? closeBracket(stack, counts, "[") : c === "}" ? closeBracket(stack, counts, "{") : undefined
        if (pending !== null && (stack.length < pending.depth || (c === ";" && stack.length === pending.depth))) pending = null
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
/** The operators that bind tighter than `+`: they belong to the operand, which then reads as empty. */
const PRODUCT_OPERATORS = new Set(["*", "/", "%"])
/** The prefix operators of an operand: a word is one only where an operand starts (`typeof x`), never after a dot. */
const PREFIX_PUNCT = new Set(["!", "~", "-", "+", "++", "--"])
const PREFIX_WORDS = new Set(["typeof", "void", "delete", "await", "new"])
/** A group, array, argument list or substitution nested deeper than this is not read; the file gets a finding instead (the reader recurses once per level). */
export const MAX_NEST = 64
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
 * A string matcher over `ID_FRAGMENTS` (Aho-Corasick): the node is the longest suffix of the text read so far that is a prefix
 * of some fragment. One reading of an expression, for the purpose of the test, is fully described by `node * STRIDE + found`,
 * where `found` is the lowest index of a fragment already completed across two pieces (`NO_FRAGMENT` if none; sticky: it only
 * decreases). Two readings in the same state are the same reading from then on, so the readings of an expression are a SET of
 * states, never a list of texts: its size is bounded by the size of the automaton, whatever the expression holds.
 */
const NO_FRAGMENT = ID_FRAGMENTS.length
const STRIDE = ID_FRAGMENTS.length + 1
const MAX_FRAGMENT = Math.max(...ID_FRAGMENTS.map((fragment) => fragment.length))
const MATCHER = (() => {
  const next = [new Map()]
  const outs = [[]]
  ID_FRAGMENTS.forEach((fragment, index) => {
    let node = 0
    for (let c = 0; c < fragment.length; c++) {
      let to = next[node].get(fragment.charCodeAt(c))
      if (to === undefined) { to = next.length; next.push(new Map()); outs.push([]); next[node].set(fragment.charCodeAt(c), to) }
      node = to
    }
    outs[node].push({ index, length: fragment.length })
  })
  const fail = new Array(next.length).fill(0)
  const queue = [...next[0].values()]
  for (let q = 0; q < queue.length; q++) {
    const node = queue[q]
    for (const [code, to] of next[node]) {
      let f = fail[node]
      while (f !== 0 && !next[f].has(code)) f = fail[f]
      fail[to] = next[f].get(code) ?? 0
      for (const out of outs[fail[to]]) outs[to].push(out)
      queue.push(to)
    }
  }
  return { next, fail, outs, cache: next.map(() => new Map()) }
})()
const STATES = MATCHER.next.length * STRIDE
/** The node after reading the character `code` in `node`. */
function matcherStep(node, code) {
  const cached = MATCHER.cache[node].get(code)
  if (cached !== undefined) return cached
  let n = node
  while (n !== 0 && !MATCHER.next[n].has(code)) n = MATCHER.fail[n]
  const to = MATCHER.next[n].get(code) ?? 0
  MATCHER.cache[node].set(code, to)
  return to
}
/**
 * The state after the piece `piece` (the text of one string token or template chunk) in `state`. A fragment is "assembled"
 * when it ends in this piece but starts in an earlier one (its length exceeds the characters of the piece read so far); one
 * that lies inside a single piece is the ordinary finding of the token check. Only the first MAX_FRAGMENT characters can
 * complete a fragment that started earlier, and the node after the piece depends only on its last MAX_FRAGMENT characters.
 */
function feedState(state, piece) {
  let node = Math.floor(state / STRIDE)
  let found = state % STRIDE
  const head = Math.min(piece.length, MAX_FRAGMENT)
  for (let c = 0; c < head; c++) {
    node = matcherStep(node, piece.charCodeAt(c))
    for (const out of MATCHER.outs[node]) if (out.length > c + 1 && out.index < found) found = out.index
  }
  if (piece.length > head) {
    node = 0
    for (let c = piece.length - MAX_FRAGMENT; c < piece.length; c++) node = matcherStep(node, piece.charCodeAt(c))
  }
  return node * STRIDE + found
}
const seenStates = new Int32Array(STATES)
let stamp = 0
/** The distinct states of `list`, in order of first appearance. */
function distinct(list) {
  if (list.length < 2) return list
  if (stamp === 0x7fffffff) { seenStates.fill(0); stamp = 0 }
  stamp++
  const result = []
  for (const state of list) if (seenStates[state] !== stamp) { seenStates[state] = stamp; result.push(state) }
  return result
}
const unionOf = (sets) => (sets.length === 1 ? sets[0] : distinct(sets.flat()))

/**
 * The id fragments the code of one token list assembles from literal pieces. Each result is `{ chain, line, fragment }`
 * (`chain` is the token the chain starts at, `fragment` the first of `ID_FRAGMENTS` some reading of the chain completes
 * across two pieces, `line` the line of the first piece it reads), or `{ line, unreadable }` for an expression the reader
 * gave up on (nested deeper than MAX_NEST). `stats.steps` counts the reader's work (tokens scanned and states moved).
 *
 * The reader does not build the texts an expression can read as: it carries the set of matcher states (see `feedState`)
 * through the expression, so a thousand conditional values cost a thousand union steps, not 2^1000 readings.
 *
 * A chain is operands joined by a binary `+`; it starts at any operand that is not itself a later operand of a chain read
 * from further left. An operand is zero or more prefix operators (`!`, `~`, `-`, `+`, `++`, `--`, `typeof`, `void`, `delete`,
 * `await`, `new`), one primary and any number of suffixes (`.name`, `?.name`, `?.[..]`, `[..]`, `(..)`, a postfix `!`, `++`
 * or `--`, a template tag), then any `*`, `/`, `%`, `**` and the operand after it. It reads as:
 * - a string or template literal: its text; a template contributes its chunks and, between them, what its substitutions
 *   read as (`` `lib:${"es/"}` `` is `lib:es/`; a substitution holding an identifier or a call reads as empty);
 *   `<literal>.concat(...)` (any number of times) appends the arguments; a non-null `!` after a literal, a group or an
 *   array changes nothing;
 * - a parenthesised group: what its content reads as. The content is a list of values separated by `?`, `:`, `||`, `&&`,
 *   `??`, `,`; each value is itself a chain, and every value is one way the group reads (so `(c ? "x:" : "y:") + "es/"`
 *   is `x:es/` and `y:es/`); the condition before a `?` is not a value;
 * - an array literal: followed by an index `[i]`, the indexed element when `i` is a number, every element otherwise
 *   (the index is not evaluated); followed by `.join(sep)`, its elements joined by `sep` (no argument: `,`; a `sep` that
 *   is not a literal reads as empty); alone, its elements joined by `,` (an array added to a string);
 * - anything else (a name, a number, a call, a member, `typeof x`, `-x`, `x++`, `kind!`, `new Foo()`, `x?.y`, `x * 2`, an
 *   object literal, a function or class, a group with any other suffix): empty, and the chain goes on after it
 *   (`"x:" + kind! + "es/"` is `x:es/`). The arguments of a call and the bodies of functions are never read.
 * An operator of lower precedence (`-`, `<`, `==`, `&&`, `?:`, `,`, `=`) ends the chain.
 */
function assembledTexts(tokens, stats = { steps: 0 }) {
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
  /** Operand starts a chain has read (or skipped as part of an operand): no second chain begins there. */
  const covered = new Uint8Array(n)
  /** The line of the first piece the chain under evaluation has read. */
  let chainLine = 0

  const lastChunk = (j) => { const list = chunksOf.get(tokens[j].tid); return list[list.length - 1] }
  /** The set after the piece `text`: every state of `set` moves; `line` is the line of the piece. */
  const feed = (set, text, line) => {
    if (chainLine === 0) chainLine = line
    stats.steps += set.length
    if (text === "") return set
    return distinct(set.map((state) => feedState(state, text)))
  }
  /** The set after `step` has moved each state of `set` on its own (a separator read from several states is computed once for each). */
  const eachState = (set, memo, step) => {
    const parts = []
    for (const state of set) {
      let part = memo.get(state)
      if (part === undefined) { part = step([state]); memo.set(state, part) }
      parts.push(part)
    }
    return unionOf(parts)
  }

  const isMemberCall = (j, name) => isPunct(tokens[j], ".") && tokens[j + 1]?.type === "id" && tokens[j + 1].text === name && isPunct(tokens[j + 2], "(") && match[j + 2] >= 0
  /** A `?.` that starts an optional chain (the `?` at `k`): the `.` is followed by a name, an index or a call, not by a digit (`a ?.5 : 1`). */
  const isOptionalChain = (k) => {
    if (!isPunct(tokens[k], "?") || !isPunct(tokens[k + 1], ".")) return false
    const after = tokens[k + 2]
    return after !== undefined && (after.type === "id" || ((isPunct(after, "[") || isPunct(after, "(")) && match[k + 2] >= 0))
  }
  /** A non-null `!` at `k`: on the line of the token before it, and not the start of `!=` / `!==`. */
  const isNonNull = (k) => isPunct(tokens[k], "!") && tokens[k].nl !== true && !isPunct(tokens[k + 1], "=")
  const skipNonNull = (k) => { while (isNonNull(k)) k++; return k }
  /** The index after the suffixes that start at `k`, none after `limit`: `.name`, `?.name`, `?.[..]`, `[..]`, `(..)`, `!`, `++`, `--`, a template tag. */
  const suffixEnd = (k, limit) => {
    while (k < limit) {
      stats.steps++
      const token = tokens[k]
      if (token.type === "tpl") {
        if (!token.first) return k
        covered[k] = 1
        k = lastChunk(k) + 1
      } else if (token.type !== "p") return k
      else if (token.text === "." && tokens[k + 1]?.type === "id") k += 2
      else if (isOptionalChain(k)) k = tokens[k + 2].type === "id" ? k + 3 : match[k + 2] + 1
      else if ((token.text === "(" || token.text === "[") && match[k] >= 0) k = match[k] + 1
      else if (isNonNull(k)) k++
      else if ((token.text === "++" || token.text === "--") && token.nl !== true) k++
      else return k
    }
    return k
  }
  /** Whether the token at `k` is a prefix operator of an operand. */
  const isPrefix = (k) => {
    const token = tokens[k]
    if (token.type === "p") return PREFIX_PUNCT.has(token.text)
    return token.type === "id" && PREFIX_WORDS.has(token.text) && !isPropName(tokens, k) && !(token.text === "new" && isPunct(tokens[k + 1], "."))
  }
  /** The index after the body of the `function` or `class` keyword at `k`, or -1 when the keyword has no body in `[k, limit)`. */
  const bodyEnd = (k, limit) => {
    for (let q = k + 1; q < limit; q++) {
      stats.steps++
      const token = tokens[q]
      if (token.type !== "p") continue
      if (token.text === "(" || token.text === "[") { if (match[q] < 0) return -1; q = match[q] } else if (token.text === "{") {
        if (match[q] < 0) return -1
        if (isBodyBrace(tokens[q - 1])) return suffixEnd(match[q] + 1, limit)
        q = match[q]
      } else if (token.text === ";") return -1
    }
    return -1
  }
  /** The index after the operand-without-products that starts at `p` (prefix operators, one primary, suffixes), or -1; every primary it skips is marked covered. */
  const simpleEnd = (p, limit) => {
    let k = p
    while (k < limit && isPrefix(k)) { stats.steps++; k++ }
    if (k >= limit) return -1
    const token = tokens[k]
    covered[k] = 1
    let end
    if (token.type === "str" || token.type === "num" || token.type === "re") end = k + 1
    else if (token.type === "tpl") { if (!token.first) return -1; end = lastChunk(k) + 1 }
    else if (token.type === "id") {
      if (token.text === "async" && tokens[k + 1]?.type === "id" && tokens[k + 1].text === "function" && tokens[k + 1].nl !== true) k++
      const word = tokens[k].text
      if ((word === "function" || word === "class") && !isPropName(tokens, k)) {
        end = bodyEnd(k, limit)
        if (end < 0) return -1
      } else end = k + 1
    } else if (token.type === "p" && (token.text === "(" || token.text === "[" || token.text === "{")) {
      if (match[k] < 0) return -1
      end = match[k] + 1
    } else return -1
    return suffixEnd(end, limit)
  }
  /** The index after the `*`, `/`, `%` and `**` operators at `k` and the operands after them (they belong to the operand before them), or `k` when none follows. */
  const productEnd = (k, limit) => {
    while (k < limit && tokens[k].type === "p" && PRODUCT_OPERATORS.has(tokens[k].text) && !isPunct(tokens[k + 1], "=")) {
      stats.steps++
      const end = simpleEnd(isPunct(tokens[k], "*") && isPunct(tokens[k + 1], "*") ? k + 2 : k + 1, limit)
      if (end < 0) return k
      k = end
    }
    return k
  }
  /** The `[from, to)` ranges of the comma-separated elements of an array or argument list (a trailing comma adds none). */
  const elementsOf = (from, to) => {
    const ranges = []
    let start = from
    for (let k = from; k < to; k++) {
      stats.steps++
      if (isPunct(tokens[k], ",")) { ranges.push([start, k]); start = k + 1 } else k = skipNested(k)
    }
    ranges.push([start, to])
    if (ranges.length > 1 && start === to) ranges.pop()
    return ranges
  }
  /** The index to continue from after a bracket or template at `k` (a bracket jumps to its closer, a template to its last chunk), or `k` itself. */
  function skipNested(k) {
    const token = tokens[k]
    if (token.type === "p" && token.text in CLOSER && match[k] >= 0) return match[k]
    if (token.type === "tpl" && token.first) return lastChunk(k)
    return k
  }

  /** The set after the expression in `[from, to)`: the union over its values (see the header). */
  function evalContent(from, to, set, depth, line) {
    if (depth > MAX_NEST) { unreadable.add(line); return set }
    const results = []
    const take = (start, end, condition) => { if (!condition) results.push(evalChain(start, end, set, depth)) }
    let start = from
    for (let k = from; k < to; k++) {
      stats.steps++
      const token = tokens[k]
      if (token.type === "p" && VALUE_SEPARATORS.has(token.text) && !isOptionalChain(k)) {
        // `a ?? b` is two `?` tokens: the left operand is a value, not the condition of a `?:`
        const nullish = isPunct(token, "?") && isPunct(tokens[k + 1], "?")
        take(start, k, token.text === "?" && !nullish)
        start = k + (nullish ? 2 : 1)
        if (nullish) k++
      } else k = skipNested(k)
    }
    take(start, to, false)
    return unionOf(results)
  }
  /** The set after the chain that starts at `from` (it stops before `limit`, at the first token that is not an operand or a binary `+`). */
  function evalChain(from, limit, set, depth) {
    let k = from
    while (k < limit) {
      const operand = evalOperand(k, limit, set, depth)
      if (operand === null) break
      set = operand.set
      k = operand.next
      if (k < limit && isPunct(tokens[k], "+") && !isPunct(tokens[k + 1], "=")) k++
      else break
    }
    return set
  }
  /** The set after a template: the chunks with what each substitution reads between them. */
  function evalTemplate(j, set, depth) {
    const chunks = chunksOf.get(tokens[j].tid)
    const line = tokens[j].line
    set = feed(set, inner(tokens[chunks[0]]), tokens[chunks[0]].line)
    for (let c = 1; c < chunks.length; c++) {
      set = evalContent(chunks[c - 1] + 1, chunks[c], set, depth + 1, line)
      set = feed(set, inner(tokens[chunks[c]]), tokens[chunks[c]].line)
    }
    return set
  }
  /** The set after the arguments of a call (`from`, `to` are the tokens inside the parentheses) are appended. */
  function evalArguments(from, to, set, depth, line) {
    for (const [a, b] of elementsOf(from, to)) set = evalContent(a, b, set, depth + 1, line)
    return set
  }
  /** The set after the elements of the array literal at `open`, joined by `separate` (a function from a set to a set). */
  function evalElements(open, set, separate, depth, line) {
    const ranges = elementsOf(open + 1, match[open])
    set = evalContent(ranges[0][0], ranges[0][1], set, depth + 1, line)
    for (let r = 1; r < ranges.length; r++) {
      set = separate(set)
      set = evalContent(ranges[r][0], ranges[r][1], set, depth + 1, line)
    }
    return set
  }
  /** `[...][i]`: the element a literal number picks, every element otherwise. */
  function evalIndexed(open, indexOpen, set, depth, line) {
    const ranges = elementsOf(open + 1, match[open])
    const index = tokens[indexOpen + 1]
    if (match[indexOpen] === indexOpen + 2 && index.type === "num" && /^\d+$/.test(index.text)) {
      const range = ranges[Number(index.text)]
      return range === undefined ? set : evalContent(range[0], range[1], set, depth + 1, line)
    }
    return unionOf(ranges.map(([a, b]) => evalContent(a, b, set, depth + 1, line)))
  }
  /** The operand at `j`: `{ set, next }` (the set after it and the index after it), or null when `j` starts no operand. */
  function evalOperand(j, limit, set, depth) {
    stats.steps++
    const token = tokens[j]
    if (token === undefined) return null
    covered[j] = 1
    const line = token.line
    const group = isPunct(token, "(") && match[j] >= 0
    const array = isPunct(token, "[") && match[j] >= 0
    if (isLiteralStart(token) || group || array) {
      // the forms the reader follows: a literal, a group or an array (not behind a prefix operator), with the suffixes it understands
      let k = token.type === "tpl" ? lastChunk(j) + 1 : match[j] >= 0 && (group || array) ? match[j] + 1 : j + 1
      const concats = []
      let indexOpen = -1
      let joinOpen = -1
      if (array) {
        if (isPunct(tokens[k], "[") && match[k] >= 0) { indexOpen = k; k = match[k] + 1 } else if (isMemberCall(k, "join")) { joinOpen = k + 2; k = match[joinOpen] + 1 }
        k = skipNonNull(k)
      } else {
        for (;;) {
          k = skipNonNull(k)
          if (!isMemberCall(k, "concat")) break
          concats.push(k + 2)
          k = match[k + 2] + 1
        }
      }
      const end = productEnd(suffixEnd(k, limit), limit)
      if (end !== k) return { set, next: end }
      if (array) {
        if (indexOpen >= 0) return { set: evalIndexed(j, indexOpen, set, depth, line), next: k }
        const separate = joinOpen < 0 || match[joinOpen] === joinOpen + 1
          ? (current) => feed(current, ",", line)
          : ((memo) => (current) => eachState(current, memo, (one) => evalContent(joinOpen + 1, match[joinOpen], one, depth + 1, line)))(new Map())
        return { set: evalElements(j, set, separate, depth, line), next: k }
      }
      if (token.type === "str") set = feed(set, inner(token), line)
      else if (token.type === "tpl") set = evalTemplate(j, set, depth)
      else set = evalContent(j + 1, match[j], set, depth + 1, line)
      for (const call of concats) set = evalArguments(call + 1, match[call], set, depth, line)
      return { set, next: k }
    }
    // anything else is one operand that reads as empty: prefix operators, a primary, suffixes, products
    let end = simpleEnd(j, limit)
    if (end < 0) return null
    end = productEnd(end, limit)
    return { set, next: end }
  }

  /** Whether a `(` or `[` at `i` stands where an operand can start (not as a call or an index of the token before it). */
  const operandPosition = (i) => i === 0 || slashAfter(tokens, i - 1) !== "div"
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
  for (let i = 0; i < n; i++) {
    stats.steps++
    if (covered[i] === 1 || !startsChain(i)) continue
    chainLine = 0
    let found = NO_FRAGMENT
    for (const state of evalChain(i, n, [NO_FRAGMENT], 0)) found = Math.min(found, state % STRIDE)
    if (found < NO_FRAGMENT) out.push({ chain: i, line: chainLine, fragment: ID_FRAGMENTS[found] })
  }
  for (const line of unreadable) out.push({ line, unreadable: true })
  return out
}

/** The work the chain reader does on `text` (the primary reading): `{ steps }`, a deterministic count of tokens scanned and states moved, for the linearity test. */
export function assembledStats(text) {
  const stats = { steps: 0 }
  assembledTexts(lex(text), stats)
  return stats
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
      if (assembled.unreadable === true) report(assembled.line, `an expression here nests more than ${MAX_NEST} levels, so the gate cannot read the text it assembles; split it into smaller statements`)
      else report(assembled.line, `\`${assembled.fragment}\` assembled from string pieces in code; ${owners}`)
    }
  }
  if (lexed.truncated) report(lexed.truncatedLine, `more than ${MAX_FORKS} slashes in this file are ambiguous between a regular expression and a division, so the gate cannot read it; reword the code around this slash (parenthesise the division, or put the regular expression in a const after a semicolon)`)
  return found.sort((a, b) => a.line - b.line).map((entry) => entry.message)
}

/** The owners `canonicalOwner` (ref.ts) rewrites: no `BuiltinRef.owner` is one of them. `tests/check-builtin-ids.test.ts` holds the two in agreement. */
const ALIAS_OWNER = "(?:Readonly(?:Array|Map|Set)|[A-Za-z0-9_$.]+Constructor|CallableFunction|NewableFunction)"
const ALIAS_NAME = new RegExp(`^${ALIAS_OWNER}$`)
const ALIAS_KEY = new RegExp(`^${ALIAS_OWNER}#[A-Za-z0-9_$.]*$`)

/** The index of the bracket that closes the one at `open`, or `tokens.length`. */
function closingIndex(tokens, open) {
  let depth = 0
  for (let i = open; i < tokens.length; i++) {
    if (tokens[i].type !== "p") continue
    if (tokens[i].text in CLOSER) depth++
    else if ([")", "]", "}"].includes(tokens[i].text) && --depth === 0) return i
  }
  return tokens.length
}

/** Whether the member chain that ends at `tokens[k]` ends in the name `owner` (`owner`, `call.ref.owner`, `ref?.owner!`). */
function endsInOwner(tokens, k) {
  while (isPunct(tokens[k], "!")) k--
  return tokens[k]?.type === "id" && tokens[k].text === "owner"
}

/** Whether the member chain that starts at `tokens[k]` ends in the name `owner`; calls and indexes inside the chain are skipped. */
function startsOwnerChain(tokens, k) {
  let last = tokens[k]
  if (last?.type !== "id") return false
  for (;;) {
    k++
    if (isPunct(tokens[k], "(") || isPunct(tokens[k], "[")) { k = closingIndex(tokens, k); last = undefined; continue }
    while (isPunct(tokens[k], "!") || isPunct(tokens[k], "?")) k++
    if (!isPunct(tokens[k], ".")) return last?.text === "owner"
    // `?.(` and `?.[` go back to the bracket case above
    if (tokens[k + 1]?.type === "id") last = tokens[++k]
  }
}

/** Whether `tokens[k]` is a string literal, or a template with no substitution, that spells an alias owner. */
const isAliasName = (token) => token !== undefined && (token.type === "str" || (token.type === "tpl" && token.first && token.last)) && ALIAS_NAME.test(inner(token))

/** Whether the alias literal at `tokens[k]` is an operand of an equality whose other operand ends in `owner`. */
function comparedWithOwner(tokens, k) {
  const isOperator = (i) => isPunct(tokens[i], "=") || isPunct(tokens[i], "!")
  let before = k
  while (isOperator(before - 1)) before--
  let after = k
  while (isOperator(after + 1)) after++
  const isEquality = (from, to) => /[=!]=/.test(tokens.slice(from, to).map((token) => token.text).join(""))
  return (isEquality(before, k) && endsInOwner(tokens, before - 1)) || (isEquality(k + 1, after + 1) && startsOwnerChain(tokens, after + 1))
}

/** The alias literals that are a `case` of the `switch` at `tokens[k]`, when its subject ends in `owner`. */
function aliasCases(tokens, k) {
  if (tokens[k].type !== "id" || tokens[k].text !== "switch" || isPropName(tokens, k) || !isPunct(tokens[k + 1], "(")) return []
  const close = closingIndex(tokens, k + 1)
  if (!endsInOwner(tokens, close - 1) || !isPunct(tokens[close + 1], "{")) return []
  const out = []
  for (let i = close + 2; i < tokens.length && !isPunct(tokens[i], "}"); i++) {
    if (tokens[i].type === "p" && tokens[i].text in CLOSER) i = closingIndex(tokens, i)
    else if (tokens[i].type === "id" && tokens[i].text === "case" && isAliasName(tokens[i + 1])) out.push(tokens[i + 1])
  }
  return out
}

/** Rule (d): `file:line: rule` findings for one source file (repository-relative). */
export function ownerAliasFindings(file, text) {
  if (!isPackageSource(file) || file.startsWith(BUILTINS_DIR)) return []
  const lexed = lexBoth(text)
  const found = new Map()
  const report = (token, what) => {
    const message = `${file}:${token.line}: owner-alias: \`${inner(token)}\` ${what}; packages/tsir/src/builtins/ref.ts canonicalises the owner, so a BuiltinRef never has it: name the canonical owner (or read \`readonlyView\` / \`spelledOwner\`)`
    found.set(message, token.line)
  }
  // fail closed, as rule (a): every reading of an undecidable slash is reported (a truncated reading is rule (a)'s finding)
  for (const tokens of [lexed.tokens, ...lexed.alts]) {
    tokens.forEach((token, k) => {
      if ((token.type === "str" || (token.type === "tpl" && token.first)) && ALIAS_KEY.test(inner(token))) report(token, "is a key of a non-canonical owner")
      if (isAliasName(token) && comparedWithOwner(tokens, k)) report(token, "is compared with an `owner`")
      for (const label of aliasCases(tokens, k)) report(label, "is a case of a switch over an `owner`")
    })
  }
  return [...found].sort((a, b) => a[1] - b[1]).map(([message]) => message)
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
    out.push(...idLiteralFindings(file, text), ...ownerAliasFindings(file, text), ...catalogueImportFindings(file, text))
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
  const status = (n) => "`" + Array.from({ length: n }, () => '${c ? "ON" : "OFF"}').join(" ") + "`"
  expect("a: many independent conditionals are not a finding", idLiteralFindings(A, `const s = ${status(200)}\n`).length, 0)
  expect("a: a fragment behind many conditionals is found", idLiteralFindings(A, `const s = ${Array.from({ length: 100 }, () => '(c ? "a" : "b")').join(" + ")} + "lib:" + (c ? "es/" : "")\n`).length, 1)
  expect("a: id split through a non-null operand", idLiteralFindings(A, `const id = "lib:" + kind! + "es/"\n`).length, 1)
  expect("a: id split through a unary operand", idLiteralFindings(A, `const id = "x:" + typeof k + -n + "es/"\n`).length, 1)
  expect("a: a lower-precedence operator ends the chain", idLiteralFindings(A, `const id = "lib:" + k - "es/"\n`).length, 0)
  expect("a: a keyword after a dot is a property name", idLiteralFindings(A, `const v = o.in / 2 + "x/y" + "lib:es/m"\n`).length, 1)
  expect("a: a division after a keyword property name", idLiteralFindings(A, `const v = o.return / 2 // "lib:es/"\n`).length, 0)
  expect("a: export default starts a regular expression", idLiteralFindings(A, `export default /x:es\\//.test(s)\n`).length, 1)
  expect("a: a function expression is an expression", idLiteralFindings(A, `const v = function () {} / 2 // "lib:es/"\n`).length, 0)
  expect("a: a class expression is an expression", idLiteralFindings(A, `const v = class {} / 2 // "lib:es/"\n`).length, 0)
  expect("a: a function declaration is a statement", idLiteralFindings(A, `function f() {}\n/^x:es\\//.test(s)\n`).length, 1)
  expect("a: assembled text is exempt in the catalogue", idLiteralFindings("packages/tsir/src/builtins/ref.ts", `const s = "lib:" + "es/"\n`).length, 0)
  expect("a: tests are not scanned", idLiteralFindings("packages/front/test/x.test.ts", `const id = "lib:es/Math#max"\n`).length, 0)
  expect("d: an owner compared with an alias", ownerAliasFindings(A, `if (call.ref.owner !== "Map" && call.ref.owner !== "ReadonlyMap") f()\n`).length, 1)
  expect("d: an owner compared with its canonical name", ownerAliasFindings(A, `if (call.ref.owner !== "Map") f()\n`).length, 0)
  expect("d: the alias on the left", ownerAliasFindings(A, `const b = "MapConstructor" === ref?.owner\n`).length, 1)
  expect("d: a case of a switch over an owner", ownerAliasFindings(A, `switch (ref.owner) { case "Set": case "ReadonlySet": f() }\n`).length, 1)
  expect("d: a member key of an alias", ownerAliasFindings(A, `const b = member === "Map#get" || member === "ReadonlyMap#get"\n`).length, 1)
  expect("d: a member key of a canonical owner", ownerAliasFindings(A, `const b = member === "Map#get"\n`).length, 0)
  expect("d: a checker reference name", ownerAliasFindings(A, `const b = refName === "Map" || refName === "ReadonlyMap"\n`).length, 0)
  expect("d: a spelled owner", ownerAliasFindings(A, `const b = ref.spelledOwner === "ObjectConstructor"\n`).length, 0)
  expect("d: comment is clean", ownerAliasFindings(A, `// owner === "ReadonlyMap", "ReadonlyMap#get"\nconst a = 1\n`).length, 0)
  expect("d: catalogue is exempt", ownerAliasFindings("packages/tsir/src/builtins/ref.ts", `const b = owner === "ReadonlyMap"\n`).length, 0)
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
  // EL-COMP-006 §4 shape (T-P2-26): its table's `JavaScript form` column holds `Number.isNaN(a)`, which neither names nor
  // claims a form; the call-forms paragraph does both, so a backticked form there that is not a `FormId` is a finding.
  const numForms = [{ id: "Number.isNaN", line: 1 }]
  const num = ["## 4. Predicates", "", "| JavaScript form | Rule |", "| --- | --- |", "| `Number.isNaN(a)` | t |", "| `Number.isSafeInteger(a)` | s |", "", "The call form `Number.isNaN` is a `FormId`.", "", "## 5. Next", ""].join("\n")
  const numSources = (text) => [{ file: "n.md", heading: /^##\s+4\.\s/, text }]
  expect("b: a number predicate named by its call-forms paragraph", formSpecFindings("forms.ts", numForms, numSources(num)).length, 0)
  expect("b: a table row's call expression does not name the form", formSpecFindings("forms.ts", numForms, numSources(num.replace("The call form `Number.isNaN` is", "The call form is"))).length, 1)
  expect("b: a backticked non-FormId in the call-forms paragraph", formSpecFindings("forms.ts", numForms, numSources(num.replace("`Number.isNaN` is a", "`Number.isNaN` and `Number.isSafeInteger` are"))).length, 1)
  expect("b: EL-COMP-006 §4 is a source", SPEC_SOURCES.some((s) => s.file === "spec/components/006-jsnum-semantics.md" && s.heading.test("## 4. Comparison, equality, and numeric predicates")), true)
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
    io.out("check-builtin-ids: ok (ids are parsed and owners canonicalised only by packages/tsir/src/builtins; every FormId is named by the specifications and no spec form is unknown)")
    return 0
  }
  for (const finding of findings) io.err(`check-builtin-ids: ${finding}`)
  io.err(`check-builtin-ids: ${findings.length} finding(s)`)
  return 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2))
