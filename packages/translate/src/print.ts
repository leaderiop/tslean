import type { LeanDoc } from "./leandoc.ts"
import { fractionParts } from "@ts-lean/tsir"
import { mangleIdent, projName } from "./names.ts"

/** Render a LeanDoc AST to Lean source text. Pure and deterministic: the same
 * AST always produces the same string. Handles precedence, parenthesization,
 * indentation (for `do` and `match`) and string escaping. */
export function print(doc: LeanDoc): string {
  return printAt(doc, 0)
}

function printAt(doc: LeanDoc, indent: number): string {
  switch (doc.k) {
    case "ident":
      // A part may itself be dotted (`TsLean.JsNum.add`): escape each segment,
      // never the whole qualified name (`«TsLean.JsNum.add»` is an unknown name).
      return doc.parts.flatMap((part) => part.split(".")).map(escapeIdent).join(".")
    case "lit":
      return printLit(doc.value)
    case "app": {
      const head = printAtom(doc.head, indent)
      const args = doc.args.map((a) => printAtom(a, indent))
      return [head, ...args].join(" ")
    }
    case "binop":
      return `(${printAt(doc.left, indent)} ${doc.op} ${printAt(doc.right, indent)})`
    case "lambda": {
      const params = doc.params.length === 0 ? "()" : doc.params.join(" ")
      return `(fun ${params} => ${printAt(doc.body, indent)})`
    }
    case "let":
      return `(let ${doc.name} := ${printAt(doc.value, indent)}; ${printAt(doc.body, indent)})`
    case "do":
      return printDo(doc.body, indent)
    case "match":
      return printMatch(doc, indent)
    case "if":
      return `(if ${printAt(doc.cond, indent)} then ${printAt(doc.thenExpr, indent)} else ${printAt(doc.elseExpr, indent)})`
    case "proj":
      return `${printAtom(doc.expr, indent)}.${projName(doc.field)}`
    case "paren":
      return isDelimited(doc.inner) ? printAt(doc.inner, indent) : `(${printAt(doc.inner, indent)})`
    case "raw":
      return doc.text
  }
}

/** Documents that already delimit themselves: a `paren` around them adds
 * nothing (`binop`/`lambda`/`if`/`let` print their own parentheses). */
function isDelimited(doc: LeanDoc): boolean {
  switch (doc.k) {
    case "ident":
    case "lit":
    case "binop":
    case "lambda":
    case "let":
    case "if":
    case "paren":
      return true
    case "proj":
      return isDelimited(doc.expr)
    case "raw":
      return /^\(.*\)$/s.test(doc.text) && balanced(doc.text) || /^[A-Za-z_«][\w.'«»]*$/.test(doc.text)
    default:
      return false
  }
}

/** True when the outer `(` of `text` closes at its very last character. */
function balanced(text: string): boolean {
  let depth = 0
  let inString = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (inString) {
      if (c === "\\") i++
      else if (c === '"') inString = false
      continue
    }
    if (c === '"') inString = true
    else if (c === "(") depth++
    else if (c === ")") {
      depth--
      if (depth === 0 && i < text.length - 1) return false
    }
  }
  return depth === 0
}

/** An application argument / projection base: compound terms are
 * parenthesized so `f (g x) y` and `(f x).field` keep their structure. */
function printAtom(doc: LeanDoc, indent = 0): string {
  const text = printAt(doc, indent)
  switch (doc.k) {
    case "app":
    case "do":
    case "match":
      return `(${text})`
    case "raw":
      return isDelimited(doc) || /^[\w.'«»]+$/.test(text) ? text : `(${text})`
    default:
      return text
  }
}

function printLit(value: string | number | boolean): string {
  if (typeof value === "string") return leanStringLiteral(value)
  if (typeof value === "boolean") return value ? "true" : "false"
  return String(value)
}

/** Whether every code unit of `s` belongs to a well-formed UTF-16 sequence
 * (no lone high or low surrogate), i.e. `s` is a sequence of Unicode scalar
 * values and so a Lean `String` holds it exactly. */
export function isWellFormedUtf16(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const u = s.charCodeAt(i)
    if (u >= 0xd800 && u <= 0xdbff) {
      const next = i + 1 < s.length ? s.charCodeAt(i + 1) : -1
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false
      i++
    } else if (u >= 0xdc00 && u <= 0xdfff) {
      return false
    }
  }
  return true
}

/** The Lean term of the JavaScript string `s` (a `TsLean.JsString`), exact
 * for every sequence of UTF-16 code units (T-P2-47). A well-formed string is
 * a Lean string literal decoded by `JsString.ofUtf16` (UTF-16 encoding of its
 * scalar values, so astral characters become their surrogate pair); a string
 * holding a lone surrogate cannot be a Lean `String` (Lean writes U+FFFD in
 * its place), so its units are spelled out with `JsString.ofUnits`. The
 * split keeps every ordinary literal's emitted text unchanged.
 *
 * A text past {@link TEXT_WHOLE} bytes is the list of its pieces, which
 * `ofUtf16` decodes one after the other (`JsString.ofStrings`, T-P6-222). */
export function jsStringTerm(s: string, longest = TEXT_PIECE): string {
  if (isWellFormedUtf16(s)) {
    const pieces = textPieces(s, longest)
    return `(TsLean.JsString.ofUtf16 ${pieces.length > 1 ? inLists(pieces.map(escapeString)) ?? `[${pieces.map(escapeString).join(", ")}]` : escapeString(s)})`
  }
  // Decimal units: a numeral is one token for every reader of the text (the
  // name-capture validator reads `0xD800` as `0` and a name `xD800`).
  const units = Array.from({ length: s.length }, (_, i) => String(s.charCodeAt(i)))
  const lists = inLists(units)
  return `(TsLean.JsString.ofUnits ${lists === undefined ? `#[${units.join(", ")}]` : `(_root_.List.toArray ${lists})`})`
}

/** The most elements that a text is written in as one list. Lean ends at some 7050 of them at the top of a declaration, and sooner inside a term. */
const LIST_WHOLE = 1000
const LIST_PIECE = 1024
/** More than {@link LIST_WHOLE} `elements` as lists that are functions of their own, as a long list literal is written (`literal-size.ts#listTerm`, T-P6-820). */
function inLists(elements: readonly string[]): string | undefined {
  if (elements.length <= LIST_WHOLE) return undefined
  const lists = Array.from({ length: Math.ceil(elements.length / LIST_PIECE) }, (_, i) => `fun _ => [${elements.slice(i * LIST_PIECE, (i + 1) * LIST_PIECE).join(", ")}]`)
  return `(TsLean.List.ofPieces [${lists.join(", ")}])`
}

/** How many elements the one list has that {@link jsStringTerm} writes `s` in with the same `longest`; 1 for a text that is no list. */
export function textElements(s: string, longest: number): number {
  const elements = isWellFormedUtf16(s) ? textPieces(s, longest).length : s.length
  return elements <= LIST_WHOLE ? elements : Math.ceil(elements / LIST_PIECE)
}

/** What a text weighs among the literals of a declaration (`literal-size.ts`), where 10000 is the most. One with a lone surrogate: 5 for 3 units, so that
 * 6000 of them, the most in one declaration, take Lean no longer than the dearest run of a constant may. Any other: 1, and a half for each {@link TEXT_WHOLE}
 * bytes past the first ones. Lean (4.34.0) takes 9 thousand heartbeats for a text in a list, 20 for one of two pieces and 5 for each piece more, so that no
 * form of 10000 takes more than the 140000 of that limit. */
export const textWeight = (s: string): number => Math.max(1, isWellFormedUtf16(s) ? (Math.ceil(utf8Length(s) / TEXT_WHOLE) + 1) / 2 : Math.ceil((5 * s.length) / 3))

/** The bytes of the UTF-8 encoding of a text, which is what a Lean literal holds. */
export function utf8Length(text: string): number {
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i)
    // Half of a surrogate pair: two of the four bytes.
    bytes += unit < 0x80 ? 1 : unit < 0x800 || (unit >= 0xd800 && unit <= 0xdfff) ? 2 : 3
  }
  return bytes
}

/** The longest text written as one `String` literal, in bytes of its UTF-8 encoding, and the longest piece of a longer one that Lean's kernel computes.
 * The kernel takes the square of a literal's length for it (`lean/TsLean/String.lean`, `ofStrings`), which is most of what a long text costs: one of
 * 10000 bytes takes 79 thousand million instructions in pieces of 64, and 24 in pieces of 8 (Lean 4.34.0, `model-run/costs.ts#unfolding`). But Lean
 * reads eight times as many pieces then, so a text that no run reads is in pieces of {@link TEXT_WHOLE} (`model-run.ts#literalTerm`). */
export const TEXT_WHOLE = 64
export const TEXT_PIECE = 8
/** The bytes of the longest text that the run of a constant may read, and a little more: its budget ends at some 7900. */
export const TEXT_READ = 8000

/** `s`, well-formed, whole up to {@link TEXT_WHOLE} bytes, else in consecutive pieces of at most `longest`, each a sequence of whole
 * scalar values. */
function textPieces(s: string, longest: number): readonly string[] {
  if (utf8Length(s) <= TEXT_WHOLE) return [s]
  const pieces: string[] = []
  let piece = ""
  let bytes = 0
  for (const char of s) {
    const size = utf8Length(char)
    if (bytes + size > longest) {
      pieces.push(piece)
      piece = ""
      bytes = 0
    }
    piece += char
    bytes += size
  }
  return [...pieces, piece]
}

/** A Lean `String` literal holding `s` exactly. `s` must be well-formed
 * UTF-16: a lone surrogate has no Lean `String` image, and writing one would
 * silently become U+FFFD, so it is an internal error here — callers with
 * source strings use `jsStringTerm` (or refuse). */
export function leanStringLiteral(s: string): string {
  if (!isWellFormedUtf16(s)) throw new Error(`ts-lean internal error: a Lean String literal cannot hold the lone surrogate in ${JSON.stringify(s)}`)
  return escapeString(s)
}

/** The Lean `TsLean.JsNum` term of a TS number literal (EL-COMP-006): the one writer of a number literal, for
 * expressions and for the oracle's literal and key codecs alike. An integral value is exact (`JsNum.int`); any other
 * finite value is the `JsNum.frac` of the double that the literal rounds to, `±(2 * half + 1) / 2 ^ (scale + 1)`. */
export function leanNumLiteral(value: number): string {
  if (Number.isNaN(value)) return "TsLean.JsNum.nan"
  if (value === Infinity) return "TsLean.JsNum.posInf"
  if (value === -Infinity) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(value)) {
    const { negative, half, scale } = fractionParts(value)
    return `(TsLean.JsNum.frac ⟨${negative}, ${half}, ${scale}⟩)`
  }
  if (Object.is(value, -0)) return "TsLean.JsNum.negZero"
  const digits = BigInt(value).toString()
  return `(TsLean.JsNum.int ${value < 0 ? `(${digits})` : digits})`
}

/** A text of ours that quotes the program, with each lone surrogate written `\u{D800}`: no file and no Lean `String` can carry one, and UTF-8
 * would write U+FFFD. Every reason and every comment that quotes a name goes through here (T-P6-770). Never a value of the program: that would
 * become another one ({@link leanStringLiteral} throws). */
export function shownText(s: string): string {
  return s.replace(/\p{Surrogate}/gu, (unit) => `\\u{${unit.charCodeAt(0).toString(16).toUpperCase()}}`)
}

/** The Lean `String` literal of a text of ours ({@link shownText}). */
export const shownLiteral = (s: string): string => escapeString(shownText(s))

/** Source text on one line of a Lean file: a line break is written `\n` / `\r`. A raw one would end a line comment, and in a doc comment it moves
 * every declaration below it off its `leanLine`: an entry of the emitted lines is one line of the file. */
const oneLine = (s: string): string => shownText(s).replaceAll("\n", "\\n").replaceAll("\r", "\\r")

/** Source text shown inside a Lean doc comment: unchanged unless it would change the comment or its lines ({@link oneLine}, T-P6-359).
 * `/-` and `-/` (which open a nested comment or close this one) get a space between their characters. */
export const docCommentText = (s: string): string => oneLine(s).replaceAll("/-", "/ -").replaceAll("-/", "- /")

/** Source text shown inside a Lean LINE comment (`-- …`): a raw line break would put the rest of the text (a synthesized record name
 * holds its field names verbatim) into the file as Lean code (T-P2-50). */
export const lineCommentText = (s: string): string => oneLine(s)

/** Escape a string literal per Lean rules: double quotes and backslashes
 * are escaped; `\n`, `\t` and `\r` use their escape sequences, other C0
 * controls and DEL use `\xNN`. Well-formed input only (`printLit` checks). */
function escapeString(s: string): string {
  const escaped = s
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("\n", "\\n")
    .replaceAll("\t", "\\t")
    .replaceAll("\r", "\\r")
    // Remaining control characters use Lean's `\xNN` escape.
    .replaceAll(/[\u0000-\u001f\u007f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, "0")}`)
  return `"${escaped}"`
}

/** One segment of an identifier, spelled by the single escaping function
 * (`mangleIdent`, T-P2-46); a segment already quoted by it stays as is. */
function escapeIdent(name: string): string {
  if (/^«[^«»]*»$/.test(name)) return name
  return mangleIdent(name)
}

function printDo(body: readonly LeanDoc[], indent: number): string {
  const inner = indent + 2
  const stmts = body.map((stmt) => `${" ".repeat(inner)}${printAt(stmt, inner)}`)
  return `do\n${stmts.join("\n")}`
}

function printMatch(doc: { readonly subject: LeanDoc; readonly arms: readonly { readonly pattern: string; readonly body: LeanDoc }[] }, indent: number): string {
  const inner = indent + 2
  const subject = printAt(doc.subject, indent)
  const arms = doc.arms.map((arm) => {
    const body = printAt(arm.body, inner + 2)
    return `${" ".repeat(inner)}| ${arm.pattern} => ${body}`
  })
  return `match ${subject} with\n${arms.join("\n")}`
}
