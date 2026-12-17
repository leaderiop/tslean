// T-P6-44: the match array (`RegExp#exec`, `String#match`), `String#search` and `String#replaceAll` with a regular
// expression, each run in Node and in the Lean engine by `../../regex-match.test.ts`. A match array is
// `(string | undefined)[]`: a capture that did not participate reads `undefined` (shown as "<u>").

// The generality corpus's patterns: tempo `iso8601Match` (shortened) and `offsetToSecs`, as module constants without `g`.
const ISO = /^([0-9]{4})-([0-1][0-9])(?:-([0-3][0-9]))?$/
const OFFSET = /([+-])([0-3][0-9]):?([0-5][0-9])(?::?([0-5][0-9]))?/
const AB = /(a)|(b)/

export function isoParts(s: string): string {
  const m = s.match(ISO)
  if (m === null) return "null"
  return `${m.length}|${m[0] ?? "<u>"}|${m[1] ?? "<u>"}|${m[2] ?? "<u>"}|${m[3] ?? "<u>"}`
}
export function offsetParts(s: string): string {
  const m = s.match(OFFSET)
  if (!m) return "null"
  return `${m[1] ?? "<u>"}|${m[2] ?? "<u>"}|${m[3] ?? "<u>"}|${m[4] ?? "<u>"}`
}
export function execAB(s: string): string {
  const m = AB.exec(s)
  return m === null ? "null" : `${m.length}|${m[0] ?? "<u>"}|${m[1] ?? "<u>"}|${m[2] ?? "<u>"}|${m[3] ?? "<u>"}`
}
export function freshExecGlobal(s: string): string {
  const m = /(x)(y)?/g.exec(s)
  return m === null ? "null" : `${m[0] ?? "<u>"}|${m[1] ?? "<u>"}|${m[2] ?? "<u>"}`
}
export function everyA(s: string): string {
  const m = s.match(/a|(b)/g)
  return m === null ? "null" : `${m.length}|${m[0] ?? "<u>"}|${m[m.length - 1] ?? "<u>"}`
}
export function emptyGlobal(s: string): number {
  const m = s.match(/x*/g)
  return m === null ? -1 : m.length
}
export function emptyGlobalUnicode(s: string): number {
  const m = s.match(/(?:)/gu)
  return m === null ? -1 : m.length
}
export function unicodeMatch(s: string): string {
  const m = s.match(/(.)(\u{1F600})?/u)
  return m === null ? "null" : `${m[0] ?? "<u>"}|${m[1] ?? "<u>"}|${m[2] ?? "<u>"}`
}
export function unitMatch(s: string): string {
  const m = s.match(/(.)(\uD83D)?/)
  return m === null ? "null" : `${m[0] ?? "<u>"}|${m[1] ?? "<u>"}|${m[2] ?? "<u>"}`
}
export function searchDigit(s: string): number {
  return s.search(/\d/)
}
export function searchIso(s: string): number {
  return s.search(ISO)
}
export function searchGlobal(s: string): number {
  return s.search(/b|\n/g)
}
export function searchAstral(s: string): number {
  return s.search(/\u{1F600}/u)
}
export function replaceAllPairs(s: string): string {
  return s.replaceAll(/a(b)?/g, "[$1|$&]")
}
export function replaceAllEmpty(s: string): string {
  return s.replaceAll(/(?:)/gu, "-")
}
export function replaceAllUnits(s: string): string {
  return s.replaceAll(/(?:)/g, "-")
}
