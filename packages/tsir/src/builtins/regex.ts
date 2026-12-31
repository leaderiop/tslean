import type { LibModelId, TsirType } from "../schema.ts"
import { canonicalModelId } from "./ref.ts"

/* ------------------------------------------------------------------ *
 * Regular-expression literals (T-P6-07, EL-COMP-012 §6.1).
 *
 * The one parser of a literal's pattern and flags: the front end refuses with
 * its reason (`TSL-E247`, located at the offset it names), the translator
 * compiles the node it returns into a `TsLean.Regex.Node`
 * (`lean/TsLean/Regex.lean`). Both read the same function, so a pattern the
 * front end admits is exactly a pattern the translator can emit.
 *
 * The node is already lowered to what the Lean matcher reads: every character
 * test is a set of inclusive ranges (over code units, or code points under
 * `u`); a negated class, `.` and the class escapes are complemented here; the
 * `i` flag closes every set under ECMA-262 Canonicalize (§22.2.2.7.3, the
 * non-Unicode case: `toUpperCase` of the code unit, kept only when it is one
 * code unit and does not map a non-ASCII unit into ASCII), so the matcher
 * never folds case. Left for run time: `g`, `m`, `u`.
 *
 * The modelled subset (everything else is refused, with the offset):
 * characters and escapes (`\d\D\s\S\w\W`, `\b\B`, `\f\n\r\t\v`, `\cX`, `\0`,
 * `\xHH`, `\uHHHH`, `\u{…}` under `u`, an identity escape of a syntax
 * character, and without `u` of any character that is not a letter or a
 * digit), classes with ranges and negation, `.`, `^`, `$`, capturing and
 * non-capturing groups, `|`, the greedy and lazy quantifiers, lookahead
 * `(?=…)`/`(?!…)`, and numbered back-references (not under `i`). Flags `g`,
 * `i`, `m`, `s`, `u`; `i` together with `u` (simple case folding) is refused.
 * Refused: lookbehind, named groups and `\k`, `\p{…}`, modifiers `(?i:…)`,
 * the flags `d`, `y` (sticky: `lastIndex` is state) and `v`, and the Annex B
 * spellings the subset does not read (legacy octal escapes, an identity escape
 * of a letter or a digit, a lone `{`, a quantified lookahead, a range with a
 * class escape at one end), and under `u` a `\B` or a negative lookahead on a
 * path that reads no character (`midPairEmpty`: V8 tries a match between the
 * two halves of a surrogate pair, the model does not).
 * ------------------------------------------------------------------ */

/** The TSIR type of a regular-expression value (T-P6-07): opaque to TSIR, carried by the translator as `TsLean.RegExp`.
 * The type mapper maps the TypeScript `RegExp` to it; a literal is its only producer. */
export const REGEXP_VALUE_TYPE: TsirType = { k: "opaque", origin: { k: "lib", name: "es/RegExp" } }

/** The library model of a literal's `libCall`: the `RegExp` constructor row, whose `RegExp.literal` form only the literal
 * lowering builds (`new RegExp(…)` itself stays refused, TSL-E205). */
export const REGEXP_LITERAL_MODEL: LibModelId = canonicalModelId({ owner: "RegExp", member: "constructor", placement: "constructor" })

/** Whether a type is {@link REGEXP_VALUE_TYPE}. Total over every value the translator's type printer meets: a hand-built
 * opaque without its origin (test inputs of `leanType`) is not the regex value. */
export function isRegExpValueType(type: TsirType): boolean {
  return type.k === "opaque" && type.origin?.k === "lib" && type.origin.name === "es/RegExp"
}

/** The TSIR type of a match array (T-P6-44, EL-COMP-012 §6.1): the TypeScript lib's `RegExpMatchArray` and
 * `RegExpExecArray` are `(string | undefined)[]`. The lib types the elements `string`, but a capture group that did not
 * participate is `undefined` at run time (ECMA-262 §22.2.7.2 RegExpBuiltinExec step 33.a), so the carrier keeps the
 * absent value: an element read at the lib's `string` type is a narrowing (a wrong one fails the model, never a wrong
 * value), and an element read at `string | undefined` is the joined option. The array's own properties (`index`,
 * `input`, `groups`, `indices`) are not carried: a read of one is refused like any property of an array. Every producer
 * of the type is covered, not only the call forms: a parameter, a field and an opaque external hold the same values. */
export const REGEXP_MATCH_ARRAY_TYPE: TsirType = { k: "array", elem: { k: "option", some: { k: "str" }, none: "undef" }, readonly: false }

/** Is `type` a list of texts that may be absent, as {@link REGEXP_MATCH_ARRAY_TYPE} is? */
export function isMaybeTextList(type: TsirType): boolean {
  return type.k === "array" && type.elem.k === "option" && type.elem.none === "undef" && type.elem.some.k === "str"
}

/** Whether a type is a match result `RegExpMatchArray | null` as the type mapper builds it: an option (absent as `null`)
 * of {@link REGEXP_MATCH_ARRAY_TYPE}. The forms that produce one (`RegExp.exec`, `String.match:regexp`) accept only it. */
export function isRegExpMatchResultType(type: TsirType): boolean {
  if (type.k !== "option" || type.none !== "null") return false
  return isMaybeTextList(type.some)
}

export type CharRange = readonly [number, number]

/** A compiled pattern: the shape of `TsLean.Regex.Node` (`seq`/`alt` n-ary here, balanced into binary nodes when
 * emitted; both are associative). */
export type RegexNode =
  | { readonly k: "empty" }
  | { readonly k: "set"; readonly ranges: readonly CharRange[] }
  | { readonly k: "seq"; readonly parts: readonly RegexNode[] }
  | { readonly k: "alt"; readonly options: readonly RegexNode[] }
  | { readonly k: "group"; readonly index: number; readonly body: RegexNode }
  | { readonly k: "rep"; readonly min: number; readonly max: number | null; readonly greedy: boolean; readonly capFrom: number; readonly capTo: number; readonly body: RegexNode }
  | { readonly k: "lineStart" }
  | { readonly k: "lineEnd" }
  | { readonly k: "wordBoundary"; readonly negated: boolean }
  | { readonly k: "look"; readonly negated: boolean; readonly body: RegexNode }
  | { readonly k: "backref"; readonly index: number }

export interface CompiledRegex {
  readonly pattern: string
  readonly flags: string
  readonly node: RegexNode
  /** The number of capture groups. */
  readonly groups: number
  readonly global: boolean
  readonly ignoreCase: boolean
  readonly multiline: boolean
  readonly dotAll: boolean
  readonly unicode: boolean
}

/** Why a literal is outside the model, and where: `offset` counts UTF-16 code units from the start of the pattern
 * (the flags start at `pattern.length + 1`, after the closing `/`). */
export interface RegexRefusal {
  readonly refused: string
  readonly offset: number
}

export function isRegexRefusal(value: CompiledRegex | RegexRefusal): value is RegexRefusal {
  return "refused" in value
}

const MAX_UNIT = 0xffff
const MAX_CODE_POINT = 0x10ffff

const DIGITS: readonly CharRange[] = [[0x30, 0x39]]
const WORD: readonly CharRange[] = [[0x30, 0x39], [0x41, 0x5a], [0x5f, 0x5f], [0x61, 0x7a]]
/** ECMA-262 §12.2 WhiteSpace and §12.3 LineTerminator (`\s`). */
const SPACE: readonly CharRange[] = [[0x09, 0x0d], [0x20, 0x20], [0xa0, 0xa0], [0x1680, 0x1680], [0x2000, 0x200a], [0x2028, 0x2029], [0x202f, 0x202f], [0x205f, 0x205f], [0x3000, 0x3000], [0xfeff, 0xfeff]]
const LINE_TERMINATORS: readonly CharRange[] = [[0x0a, 0x0a], [0x0d, 0x0d], [0x2028, 0x2029]]

/** Sorted, merged ranges. */
export function normalizeRanges(ranges: readonly CharRange[]): CharRange[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const out: [number, number][] = []
  for (const [lo, hi] of sorted) {
    const last = out[out.length - 1]
    if (last !== undefined && lo <= last[1] + 1) last[1] = Math.max(last[1], hi)
    else out.push([lo, hi])
  }
  return out
}

/** The complement of `ranges` within `[0, max]`. */
function complement(ranges: readonly CharRange[], max: number): CharRange[] {
  const out: CharRange[] = []
  let next = 0
  for (const [lo, hi] of normalizeRanges(ranges)) {
    if (lo > next) out.push([next, lo - 1])
    next = Math.max(next, hi + 1)
  }
  if (next <= max) out.push([next, max])
  return out
}

let canonicalTable: Uint16Array | undefined

/** ECMA-262 Canonicalize (§22.2.2.7.3) for a pattern without `u`: the code unit `toUpperCase` maps it to, when that
 * is one code unit and does not take a non-ASCII unit into ASCII; the unit itself otherwise. */
function canonical(): Uint16Array {
  if (canonicalTable !== undefined) return canonicalTable
  const table = new Uint16Array(MAX_UNIT + 1)
  for (let c = 0; c <= MAX_UNIT; c += 1) {
    const upper = String.fromCharCode(c).toUpperCase()
    const cu = upper.length === 1 ? upper.charCodeAt(0) : c
    table[c] = c >= 128 && cu < 128 ? c : cu
  }
  canonicalTable = table
  return table
}

/** Every code unit whose Canonicalize equals that of a member of `ranges`: the set a CharacterSetMatcher under `i`
 * accepts (§22.2.2.7.2). */
function caseClosure(ranges: readonly CharRange[]): CharRange[] {
  const table = canonical()
  const hit = new Uint8Array(MAX_UNIT + 1)
  for (const [lo, hi] of ranges) for (let c = lo; c <= Math.min(hi, MAX_UNIT); c += 1) hit[table[c]!] = 1
  const out: CharRange[] = []
  let start = -1
  for (let c = 0; c <= MAX_UNIT + 1; c += 1) {
    const member = c <= MAX_UNIT && hit[table[c]!] === 1
    if (member && start < 0) start = c
    if (!member && start >= 0) {
      out.push([start, c - 1])
      start = -1
    }
  }
  return out
}

class Refused extends Error {
  readonly reason: string
  readonly offset: number
  constructor(reason: string, offset: number) {
    super(reason)
    this.reason = reason
    this.offset = offset
  }
}

const SYNTAX_CHARACTERS = "^$\\.*+?()[]{}|/"
const isDigit = (c: number | undefined): boolean => c !== undefined && c >= 0x30 && c <= 0x39
const isHex = (c: number | undefined): boolean => c !== undefined && ((c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x46) || (c >= 0x61 && c <= 0x66))
const isAsciiLetter = (c: number | undefined): boolean => c !== undefined && ((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a))
const ch = (s: string): number => s.charCodeAt(0)

type ClassAtom = { readonly k: "char"; readonly c: number } | { readonly k: "set"; readonly ranges: readonly CharRange[] }

class Parser {
  /** The pattern as characters: code units, or code points under `u`; `at[i]` is the code-unit offset of `chars[i]`. */
  private readonly chars: number[] = []
  private readonly at: number[] = []
  private i = 0
  private groups = 0
  private readonly max: number
  private readonly unicode: boolean
  private readonly ignoreCase: boolean
  private readonly dotAll: boolean
  private readonly totalGroups: number
  /** The code-unit offset of the first `\B` or negative lookahead (the constructs that can succeed between the two
   * halves of a surrogate pair without reading a character), for the `u` refusal of {@link compileRegex}. */
  midPairAssertion: number | undefined

  constructor(pattern: string, unicode: boolean, ignoreCase: boolean, dotAll: boolean, totalGroups: number) {
    this.unicode = unicode
    this.ignoreCase = ignoreCase
    this.dotAll = dotAll
    this.totalGroups = totalGroups
    for (let k = 0; k < pattern.length; ) {
      const c = unicode ? pattern.codePointAt(k)! : pattern.charCodeAt(k)
      this.chars.push(c)
      this.at.push(k)
      k += c > MAX_UNIT ? 2 : 1
    }
    this.at.push(pattern.length)
    this.max = unicode ? MAX_CODE_POINT : MAX_UNIT
  }

  private peek(ahead = 0): number | undefined {
    return this.chars[this.i + ahead]
  }
  private offset(index = this.i): number {
    return this.at[Math.min(index, this.at.length - 1)]!
  }
  private refuse(reason: string, index = this.i): never {
    throw new Refused(reason, this.offset(index))
  }
  private eat(c: number): boolean {
    if (this.peek() !== c) return false
    this.i += 1
    return true
  }

  parse(): { readonly node: RegexNode; readonly groups: number } {
    const node = this.disjunction()
    if (this.i < this.chars.length) this.refuse(this.peek() === ch(")") ? "an unmatched `)`" : "a character the pattern grammar does not read")
    return { node, groups: this.groups }
  }

  /** A character set as the matcher reads it: closed under Canonicalize under `i`, then complemented when `negated`. */
  private charSet(ranges: readonly CharRange[], negated: boolean): RegexNode {
    const closed = this.ignoreCase ? caseClosure(ranges) : normalizeRanges(ranges)
    return { k: "set", ranges: negated ? complement(closed, this.max) : closed }
  }

  private disjunction(): RegexNode {
    const options = [this.alternative()]
    while (this.eat(ch("|"))) options.push(this.alternative())
    return options.length === 1 ? options[0]! : { k: "alt", options }
  }

  private alternative(): RegexNode {
    const parts: RegexNode[] = []
    for (;;) {
      const c = this.peek()
      if (c === undefined || c === ch("|") || c === ch(")")) break
      parts.push(this.term())
    }
    return parts.length === 0 ? { k: "empty" } : parts.length === 1 ? parts[0]! : { k: "seq", parts }
  }

  private term(): RegexNode {
    const start = this.i
    const c = this.peek()!
    if (c === ch("^")) {
      this.i += 1
      return this.unquantified({ k: "lineStart" }, "an anchor")
    }
    if (c === ch("$")) {
      this.i += 1
      return this.unquantified({ k: "lineEnd" }, "an anchor")
    }
    if (c === ch("\\") && (this.peek(1) === ch("b") || this.peek(1) === ch("B"))) {
      const negated = this.peek(1) === ch("B")
      if (negated) this.midPairAssertion ??= this.offset(start)
      this.i += 2
      return this.unquantified({ k: "wordBoundary", negated }, "a word boundary")
    }
    if (c === ch("(") && this.peek(1) === ch("?")) {
      const kind = this.peek(2)
      if (kind === ch("=") || kind === ch("!")) {
        if (kind === ch("!")) this.midPairAssertion ??= this.offset(start)
        this.i += 3
        const body = this.disjunction()
        if (!this.eat(ch(")"))) this.refuse("an unterminated group")
        return this.unquantified({ k: "look", negated: kind === ch("!"), body }, "a lookahead (Annex B quantified assertion)")
      }
      if (kind === ch("<") && (this.peek(3) === ch("=") || this.peek(3) === ch("!"))) this.refuse("a lookbehind assertion", start)
      if (kind === ch("<")) this.refuse("a named capture group", start)
      if (kind !== ch(":")) this.refuse("a group modifier or an unknown group kind", start)
    }
    const capFrom = this.groups + 1
    const atom = this.atom()
    const capTo = this.groups + 1
    return this.quantified(atom, capFrom, capTo)
  }

  /** An assertion is never quantified in the subset. */
  private unquantified(node: RegexNode, what: string): RegexNode {
    const c = this.peek()
    if (c === ch("*") || c === ch("+") || c === ch("?") || (c === ch("{") && this.braceQuantifier() !== undefined)) this.refuse(`a quantifier on ${what}`)
    return node
  }

  /** `{n}`, `{n,}`, `{n,m}` at the cursor (not consumed), or `undefined`. */
  private braceQuantifier(): { readonly min: number; readonly max: number | null; readonly length: number } | undefined {
    if (this.peek() !== ch("{")) return undefined
    let k = 1
    let min = ""
    while (isDigit(this.peek(k))) min += String.fromCharCode(this.peek(k++)!)
    if (min === "") return undefined
    let max: string | null = min
    if (this.peek(k) === ch(",")) {
      k += 1
      max = ""
      while (isDigit(this.peek(k))) max += String.fromCharCode(this.peek(k++)!)
      if (max === "") max = null
    }
    if (this.peek(k) !== ch("}")) return undefined
    return { min: Number(min), max: max === null ? null : Number(max), length: k + 1 }
  }

  private quantified(atom: RegexNode, capFrom: number, capTo: number): RegexNode {
    const c = this.peek()
    let min: number
    let max: number | null
    if (c === ch("*")) [min, max] = [0, null]
    else if (c === ch("+")) [min, max] = [1, null]
    else if (c === ch("?")) [min, max] = [0, 1]
    else if (c === ch("{")) {
      const brace = this.braceQuantifier()
      if (brace === undefined) this.refuse("a lone `{` (Annex B literal brace)")
      if (brace.max !== null && brace.max < brace.min) this.refuse("a quantifier range out of order")
      if (!Number.isSafeInteger(brace.min) || (brace.max !== null && !Number.isSafeInteger(brace.max))) this.refuse("a quantifier bound too large")
      ;[min, max] = [brace.min, brace.max]
      this.i += brace.length - 1
    } else return atom
    this.i += 1
    const greedy = !this.eat(ch("?"))
    return { k: "rep", min, max, greedy, capFrom, capTo, body: atom }
  }

  private atom(): RegexNode {
    const c = this.peek()!
    const start = this.i
    if (c === ch("*") || c === ch("+") || c === ch("?")) this.refuse("a quantifier with nothing to repeat")
    if (c === ch("{")) {
      if (this.braceQuantifier() !== undefined) this.refuse("a quantifier with nothing to repeat")
      this.refuse("a lone `{` (Annex B literal brace)")
    }
    if ((c === ch("}") || c === ch("]")) && this.unicode) this.refuse("a lone bracket under the `u` flag")
    this.i += 1
    if (c === ch(".")) return this.charSet(this.dotAll ? [[0, this.max]] : complement(LINE_TERMINATORS, this.max), false)
    if (c === ch("(")) {
      let index: number | undefined
      if (this.peek() === ch("?")) this.i += 2
      else index = ++this.groups
      const body = this.disjunction()
      if (!this.eat(ch(")"))) this.refuse("an unterminated group", start)
      return index === undefined ? body : { k: "group", index, body }
    }
    if (c === ch("[")) return this.characterClass(start)
    if (c === ch("\\")) return this.atomEscape(start)
    return this.charSet([[c, c]], false)
  }

  private atomEscape(start: number): RegexNode {
    const c = this.peek()
    if (c === undefined) this.refuse("a `\\` at the end of the pattern", start)
    if (c >= ch("1") && c <= ch("9")) {
      let digits = ""
      while (isDigit(this.peek())) digits += String.fromCharCode(this.chars[this.i++]!)
      const index = Number(digits)
      if (index > this.totalGroups) this.refuse("a decimal escape that names no group (Annex B octal or identity escape)", start)
      if (this.ignoreCase) this.refuse("a back-reference under the `i` flag", start)
      return { k: "backref", index }
    }
    if (c === ch("k")) this.refuse("a named back-reference", start)
    const set = this.classEscape()
    if (set !== undefined) return this.charSet(set, false)
    const value = this.characterEscape(start, false)
    return this.charSet([[value, value]], false)
  }

  /** `\d\D\s\S\w\W` (cursor on the letter): its set, consumed; `undefined` when the cursor is not on one. */
  private classEscape(): CharRange[] | undefined {
    const c = this.peek()
    const table: Record<string, readonly CharRange[]> = { d: DIGITS, s: SPACE, w: WORD }
    const letter = c === undefined ? "" : String.fromCharCode(c)
    const lower = letter.toLowerCase()
    if (!(lower in table) || (letter !== "d" && letter !== "D" && letter !== "s" && letter !== "S" && letter !== "w" && letter !== "W")) return undefined
    this.i += 1
    const base = table[lower]!
    return letter === lower ? [...base] : complement(base, this.max)
  }

  /** A CharacterEscape (cursor after the `\`): its character, consumed. `inClass` reads `\b` as backspace and `\-`. */
  private characterEscape(start: number, inClass: boolean): number {
    const c = this.peek()!
    this.i += 1
    const controls: Record<string, number> = { f: 0x0c, n: 0x0a, r: 0x0d, t: 0x09, v: 0x0b }
    const letter = String.fromCharCode(c)
    if (letter in controls && c < 0x80) return controls[letter]!
    if (inClass && c === ch("b")) return 0x08
    if (inClass && c === ch("-")) return c
    if (c === ch("c")) {
      const next = this.peek()
      if (!isAsciiLetter(next)) this.refuse("a `\\c` not followed by an ASCII letter (Annex B)", start)
      this.i += 1
      return next! % 32
    }
    if (c === ch("0")) {
      if (isDigit(this.peek())) this.refuse("a legacy octal escape", start)
      return 0
    }
    if (isDigit(c)) this.refuse("a legacy octal escape", start)
    if (c === ch("x")) {
      if (!isHex(this.peek()) || !isHex(this.peek(1))) this.refuse("a `\\x` without two hexadecimal digits (Annex B identity escape)", start)
      const value = parseInt(String.fromCharCode(this.peek()!, this.peek(1)!), 16)
      this.i += 2
      return value
    }
    if (c === ch("u")) return this.unicodeEscape(start)
    if (c === ch("p") || c === ch("P")) this.refuse("a Unicode property escape", start)
    if (this.unicode) {
      if (SYNTAX_CHARACTERS.includes(letter)) return c
      this.refuse("an identity escape the `u` flag does not allow", start)
    }
    if (isAsciiLetter(c) || isDigit(c)) this.refuse("an identity escape of a letter or a digit (Annex B)", start)
    return c
  }

  /** `\uHHHH`, a surrogate pair of two of them under `u`, or `\u{…}` under `u` (cursor after the `u`). */
  private unicodeEscape(start: number): number {
    if (this.unicode && this.peek() === ch("{")) {
      let k = 1
      let hex = ""
      while (isHex(this.peek(k))) hex += String.fromCharCode(this.peek(k++)!)
      if (hex === "" || this.peek(k) !== ch("}")) this.refuse("a malformed `\\u{…}` escape", start)
      const value = parseInt(hex, 16)
      if (value > MAX_CODE_POINT) this.refuse("a `\\u{…}` escape above U+10FFFF", start)
      this.i += k + 1
      return value
    }
    const hex4 = (from: number): number | undefined => {
      for (let k = 0; k < 4; k += 1) if (!isHex(this.peek(from + k))) return undefined
      return parseInt(String.fromCharCode(this.peek(from)!, this.peek(from + 1)!, this.peek(from + 2)!, this.peek(from + 3)!), 16)
    }
    const value = hex4(0)
    if (value === undefined) this.refuse("a `\\u` without four hexadecimal digits (Annex B identity escape)", start)
    this.i += 4
    if (this.unicode && value >= 0xd800 && value <= 0xdbff && this.peek() === ch("\\") && this.peek(1) === ch("u")) {
      const low = hex4(2)
      if (low !== undefined && low >= 0xdc00 && low <= 0xdfff) {
        this.i += 6
        return (value - 0xd800) * 0x400 + (low - 0xdc00) + 0x10000
      }
    }
    return value
  }

  private characterClass(start: number): RegexNode {
    const negated = this.eat(ch("^"))
    const ranges: CharRange[] = []
    for (;;) {
      const c = this.peek()
      if (c === undefined) this.refuse("an unterminated character class", start)
      if (c === ch("]")) {
        this.i += 1
        break
      }
      const atomStart = this.i
      const first = this.classAtom()
      if (this.peek() === ch("-") && this.peek(1) !== ch("]") && this.peek(1) !== undefined) {
        this.i += 1
        const second = this.classAtom()
        if (first.k !== "char" || second.k !== "char") this.refuse("a class range with a class escape at one end", atomStart)
        if (first.c > second.c) this.refuse("a class range out of order", atomStart)
        ranges.push([first.c, second.c])
      } else if (first.k === "char") ranges.push([first.c, first.c])
      else for (const range of first.ranges) ranges.push(range)
    }
    return this.charSet(ranges, negated)
  }

  private classAtom(): ClassAtom {
    const c = this.peek()!
    const start = this.i
    this.i += 1
    if (c !== ch("\\")) return { k: "char", c }
    if (this.peek() === undefined) this.refuse("a `\\` at the end of the pattern", start)
    if (this.peek() === ch("k")) this.refuse("a named back-reference", start)
    if (this.peek() === ch("c") && !isAsciiLetter(this.peek(1))) this.refuse("a `\\c` in a class not followed by an ASCII letter (Annex B)", start)
    const set = this.classEscape()
    if (set !== undefined) return { k: "set", ranges: set }
    return { k: "char", c: this.characterEscape(start, true) }
  }
}

/** How a node can succeed at a position between the lead and the trail of a surrogate pair under `u`, where V8 (the
 * DRT oracle) also tries a match although ECMA-262 never does (RegExpBuiltinExec advances by AdvanceStringIndex). There
 * no character can be read (V8 refuses a lone trail that follows a lead), `^`, `$` and `\b` fail (neither half is a
 * line terminator or a word character), so only a path that consumes nothing can succeed. `any`: such a path exists,
 * counting `\B` (which succeeds there) and a negative lookahead (conservatively); `plain`: one exists without them. A
 * plain path matches at every position, so a search that reaches the pair's lead already succeeds there and never tries
 * the middle; a pattern with `any` but not `plain` can match only in the middle, where the model never looks. */
function midPairEmpty(node: RegexNode): { readonly any: boolean; readonly plain: boolean } {
  switch (node.k) {
    case "empty":
    case "backref":
      return { any: true, plain: true }
    case "set":
    case "lineStart":
    case "lineEnd":
      return { any: false, plain: false }
    case "wordBoundary":
      return { any: node.negated, plain: false }
    case "look":
      return node.negated ? { any: true, plain: false } : midPairEmpty(node.body)
    case "group":
      return midPairEmpty(node.body)
    case "rep": {
      if (node.min === 0) return { any: true, plain: true }
      return midPairEmpty(node.body)
    }
    case "seq": {
      const parts = node.parts.map(midPairEmpty)
      return { any: parts.every((p) => p.any), plain: parts.every((p) => p.plain) }
    }
    case "alt": {
      const options = node.options.map(midPairEmpty)
      return { any: options.some((p) => p.any), plain: options.some((p) => p.plain) }
    }
  }
}

/** The number of capturing groups of a pattern (`(` not followed by `?`, outside classes and escapes): the bound a
 * decimal escape is read against (a back-reference may name a later group). */
function countGroups(pattern: string): number {
  let count = 0
  let inClass = false
  for (let k = 0; k < pattern.length; k += 1) {
    const c = pattern[k]
    if (c === "\\") k += 1
    else if (inClass) inClass = c !== "]"
    else if (c === "[") inClass = true
    else if (c === "(" && pattern[k + 1] !== "?") count += 1
  }
  return count
}

/** Parse and compile a literal's pattern and flags (ECMA-262 §22.2.1, §22.2.3.1), or the reason it is outside the
 * model. */
export function compileRegex(pattern: string, flags: string): CompiledRegex | RegexRefusal {
  const flagsAt = pattern.length + 1
  const seen = new Set<string>()
  for (let k = 0; k < flags.length; k += 1) {
    const flag = flags[k]!
    if (seen.has(flag)) return { refused: `the flag \`${flag}\` given twice`, offset: flagsAt + k }
    seen.add(flag)
    if (flag === "d") return { refused: "the flag `d` (match indices)", offset: flagsAt + k }
    if (flag === "y") return { refused: "the flag `y` (sticky matching reads and writes `lastIndex`)", offset: flagsAt + k }
    if (flag === "v") return { refused: "the flag `v` (Unicode sets)", offset: flagsAt + k }
    if (!"gimsu".includes(flag)) return { refused: `the unknown flag \`${flag}\``, offset: flagsAt + k }
  }
  const unicode = seen.has("u")
  const ignoreCase = seen.has("i")
  if (unicode && ignoreCase) return { refused: "the flags `i` and `u` together (simple case folding)", offset: flagsAt + flags.indexOf(flags.indexOf("i") > flags.indexOf("u") ? "i" : "u") }
  try {
    const parser = new Parser(pattern, unicode, ignoreCase, seen.has("s"), countGroups(pattern))
    const parsed = parser.parse()
    if (unicode && parser.midPairAssertion !== undefined) {
      const mid = midPairEmpty(parsed.node)
      if (mid.any && !mid.plain) return { refused: "a `\\B` or a negative lookahead under the `u` flag on a path that reads no character (it can match between the two halves of a surrogate pair, a position V8 tries and the model does not)", offset: parser.midPairAssertion }
    }
    return { pattern, flags, node: parsed.node, groups: parsed.groups, global: seen.has("g"), ignoreCase, multiline: seen.has("m"), dotAll: seen.has("s"), unicode }
  } catch (error) {
    if (error instanceof Refused) return { refused: error.reason, offset: error.offset }
    throw error
  }
}
