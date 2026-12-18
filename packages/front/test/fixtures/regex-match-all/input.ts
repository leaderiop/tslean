// T-P6-73: `String#matchAll` where its iterator is consumed at once, and a function replacement of `replace` /
// `replaceAll`; the guards of `../../regex-match-all.test.ts`.
const AB = /(a)|(b)/
const ABG = /(a)|(b)/g

// matchAll: admitted where the iterator is consumed at once.
export function loopAll(s: string): number {
  let n = 0
  for (const m of s.matchAll(/a(b)?/g)) n += m.length
  return n
}
export function loopParens(s: string): number {
  let n = 0
  for (const m of (s.matchAll(/a/g))) n += m.length
  return n
}
export function spreadAll(s: string): number {
  return [...s.matchAll(/a(b)?/g)].length
}
// matchAll: every other use keeps the iterator.
export function iteratorValue(s: string): number {
  const it = s.matchAll(/a/g)
  let n = 0
  for (const m of it) n += m.length
  return n
}
export function arrayFrom(s: string): number {
  return Array.from(s.matchAll(/a/g)).length
}
export function loopBody(s: string): number {
  let n = 0
  for (const m of [s]) n += [...m].length + (s.matchAll(/a/g) === null ? 1 : 0)
  return n
}
export function noGlobal(s: string): number {
  let n = 0
  // a regular expression without `g` (a TypeError at run time); the checker types the call all the same
  for (const m of s.matchAll(/a/)) n += m.length
  return n
}
export function constGlobal(s: string): number {
  let n = 0
  for (const m of s.matchAll(ABG)) n += m.length
  return n
}

// A function replacement.
export function fnMatch(s: string): string {
  return s.replace(/a(b)?/g, (m: string) => `[${m}]`)
}
export function fnAll(s: string): string {
  return s.replace(AB, (m: string, p1: string | undefined, p2: string | undefined, off: number, whole: string) => `${m}${p1 ?? ""}${p2 ?? ""}${off}${whole}`)
}
export function fnNone(s: string): string {
  return s.replaceAll(/a/g, () => "-")
}
function shout(m: string): string {
  return `${m}!`
}
export function fnNamed(s: string): string {
  return s.replace(/a/, shout)
}
export function fnBoolParam(s: string): string {
  return s.replace(/a/, (m: string, p1: boolean) => (p1 ? m : ""))
}
export function fnRest(s: string): string {
  return s.replace(/a/, (...parts: string[]) => parts.join(""))
}
export function fnConstGlobal(s: string): string {
  return s.replace(ABG, (m: string) => m)
}
export function fnReplaceAllNoGlobal(s: string): string {
  return s.replaceAll(/a/, (m: string) => m)
}
export function fnReplaceAllConst(s: string): string {
  return s.replaceAll(ABG, (m: string) => m)
}
function count(...ms: RegExpExecArray[]): number {
  return ms.length
}
export function restSpread(s: string): number {
  return count(...s.matchAll(/a/g))
}
export function splitLoop(s: string): number {
  let n = 0
  for (const p of s.split(",")) n += p.length
  return n
}
export function fnNumberAt(s: string): string {
  return s.replace(/a/, (m: string, off: number) => `${m}${off}`)
}
export function fnStringResult(s: string): string {
  return s.replace(/a/, (m: string): string => m)
}
type Mark = "*" | "+"
export function fnUnionResult(s: string): string {
  return s.replace(/a|b/g, (m: string): Mark => (m === "a" ? "*" : "+"))
}
