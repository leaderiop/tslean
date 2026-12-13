// T-P6-07: regular-expression literals and the members the model runs (RegExp#test, String#replace and String#split
// with a regular expression), each run in Node and in the Lean engine by `../../regex-literal.test.ts`.

// The generality corpus's patterns (std-semver `isValidString`, tempo `fixedLengthByOffset` / `validOffset` /
// `iso8601Match`, zod's string formats), as module constants without `g` (stateless receivers) or at the call.
const OFFSET = /^([+-])[0-3][0-9]:[0-5][0-9](?::[0-5][0-9])?$/
const CUID = /^c[^\s-]{8,}$/i
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/
const UUID = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/i
const DURATION = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/
const EMAIL = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i
const IPV4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/
const BASE64 = /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/
const ISO8601 = /^([0-9]{4})-([0-1][0-9])(?:-([0-3][0-9]))?(?:[T ]?([0-2][0-9])(?::([0-5][0-9]))?(?::([0-5][0-9]))?)?(\.[0-9]+)?(Z|(?:\+|\-)[0-9]{2}:?[0-9]{2}(?::?[0-9]{2})?)?$/

export function semverIdentifier(s: string): boolean {
  return /[0-9A-Za-z-]+/.test(s)
}
export function offset(s: string): boolean {
  return OFFSET.test(s)
}
export function cuid(s: string): boolean {
  return CUID.test(s)
}
export function ulid(s: string): boolean {
  return ULID.test(s)
}
export function uuid(s: string): boolean {
  return UUID.test(s)
}
export function duration(s: string): boolean {
  return DURATION.test(s)
}
export function email(s: string): boolean {
  return EMAIL.test(s)
}
export function ipv4(s: string): boolean {
  return IPV4.test(s)
}
export function base64(s: string): boolean {
  return BASE64.test(s)
}
export function iso8601(s: string): boolean {
  return ISO8601.test(s)
}

// Engine features: backtracking order, captures reset per iteration, lazy and greedy, empty iterations,
// back-references, lookahead, anchors under m, `.` under s and u, case folding under i, word boundaries.
export function backtrack(s: string): boolean {
  return /^(a|ab)(c|bcd)(d*)$/.test(s)
}
export function nestedStar(s: string): boolean {
  return /^(a*)*b$/.test(s)
}
export function backref(s: string): boolean {
  return /(\w)\1/.test(s)
}
export function lookahead(s: string): boolean {
  return /^(?=.*\d)(?!.*\s)\w{3,}$/.test(s)
}
export function multiline(s: string): boolean {
  return /^b$/m.test(s)
}
export function dotAll(s: string): boolean {
  return /^a.b$/s.test(s)
}
export function codePoint(s: string): boolean {
  return /^.$/u.test(s)
}
export function codeUnit(s: string): boolean {
  return /^.$/.test(s)
}
export function astralClass(s: string): boolean {
  return /[\u{1F600}-\u{1F64F}]/u.test(s)
}
export function caseless(s: string): boolean {
  return /^[a-z]+$/i.test(s)
}
export function wordEdge(s: string): boolean {
  return /\bab\B/.test(s)
}
export function freshGlobal(s: string): boolean {
  return /a/g.test(s)
}

// Under u, beside astral characters: a back-reference compares characters (a captured lone lead surrogate is not the
// lead half of a pair), and the zero-width constructs the model admits never match between the halves of a pair.
export function unicodeBackref(s: string): boolean {
  return /(.)\1/u.test(s)
}
export function unicodeNotEdgeThenB(s: string): boolean {
  return /\Bb/u.test(s)
}

// String#replace with a regular expression and a string replacement (GetSubstitution).
export function spaces(s: string): string {
  return s.replace(/\s/g, " ")
}
export function firstPair(s: string): string {
  return s.replace(/(a)(b)?/, "[$2$1$&$$]")
}
export function everyPair(s: string): string {
  return s.replace(/(a)(b)?/g, "<$`|$'|$0$01$3$10>")
}
export function emptyMatches(s: string): string {
  return s.replace(/x*/g, "-")
}
export function lazyEmpty(s: string): string {
  return s.replace(/a*?/g, "_")
}
export function astralGlobal(s: string): string {
  return s.replace(/(?:)/gu, ".")
}
export function unitGlobal(s: string): string {
  return s.replace(/(?:)/g, ".")
}
export function upperWords(s: string): string {
  return s.replace(/\b[a-z]/gi, "#")
}

export function unicodeEdges(s: string): string {
  return s.replace(/\b/gu, "|")
}
export function unicodeBeforeNonA(s: string): string {
  return s.replace(/(?=[^a])/gu, "|")
}
export function unicodeNotAstral(s: string): string {
  return s.replace(/(?!\u{1F600})[^\n]/gu, "#")
}
export function unicodePairs(s: string): string {
  return s.replace(/(.)\1/gu, "<$1>")
}

// String#split with a regular expression (RegExp.prototype[@@split]).
export function onCommas(s: string): string[] {
  return s.split(/\s*,\s*/)
}
export function onEmpty(s: string): string[] {
  return s.split(/(?:)/)
}
export function onEmptyUnicode(s: string): string[] {
  return s.split(/(?:)/u)
}
export function keepSeparators(s: string): string[] {
  return s.split(/(-)/)
}
export function optionalCapture(s: string): string[] {
  return s.split(/a(b)?/)
}
export function unicodeOnEdges(s: string): string[] {
  return s.split(/\b/u)
}
export function unicodeBeforeNonWord(s: string): string[] {
  return s.split(/(?=\W)/u)
}
export function limited(s: string, n: number): string[] {
  return s.split(/b/, n)
}

// A thrown regular expression has no tsl-value/0 codec: the translator refuses the function (TSL-E509).
export function throwsRegex(s: string): number {
  if (s === "") throw /a/
  return s.length
}
