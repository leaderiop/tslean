// T-P6-73: `String#matchAll` consumed at once (`for…of`, an array spread) and a function replacement of `replace` /
// `replaceAll`, each run in Node and in the Lean engine by `../../regex-match-all.test.ts`. A capture that did not
// participate reads `undefined` (shown as "<u>").

export function loopAll(s: string): string {
  let out = ""
  for (const m of s.matchAll(/a(b)?|(x)/g)) out += `[${m.length}:${m[0] ?? "<u>"}|${m[1] ?? "<u>"}|${m[2] ?? "<u>"}]`
  return out
}
export function spreadCount(s: string): number {
  return [...s.matchAll(/(?:)/g)].length
}
export function spreadCountUnicode(s: string): number {
  return [...(s.matchAll(/(?:)/gu))].length
}
export function spreadLast(s: string): string {
  const all = [...s.matchAll(/(.)(\u{1F600})?/gu)]
  const last = all[all.length - 1]
  return last === undefined ? "none" : `${all.length}|${last[0] ?? "<u>"}|${last[1] ?? "<u>"}|${last[2] ?? "<u>"}`
}
export function unitPairs(s: string): string {
  let out = ""
  for (const m of s.matchAll(/(.)(\uD83D)?/g)) out += `${m[1] ?? "<u>"}${m[2] === undefined ? "." : "!"}`
  return out
}
export function upperAll(s: string): string {
  return s.replace(/a+|\u{1F600}/gu, (m: string) => `${m.length}!`)
}
export function firstOnly(s: string): string {
  return s.replace(/(a)|(b)/, (m: string, p1: string | undefined, p2: string | undefined, off: number) => `<${m}${p1 ?? "u"}${p2 ?? "u"}${off}>`)
}
export function withInput(s: string): string {
  return s.replace(/(a)|(b)/g, (m: string, p1: string | undefined, p2: string | undefined, off: number, whole: string) => `<${p1 ?? "u"}${p2 ?? "u"}${off}${whole.length}>`)
}
export function constant(s: string): string {
  return s.replaceAll(/x*/g, () => "-")
}
export function allCaps(s: string): string {
  return s.replaceAll(/(a)(b)?/g, (m: string, p1: string, p2?: string) => `${p1}${p2 ?? "_"}${m.length}`)
}
export function emptyOffsets(s: string): string {
  return s.replaceAll(/(?:)/g, (m: string, off: number) => `${off}`)
}
type Mark = "*" | "+"
export function marks(s: string): string {
  return s.replace(/a|(b)/g, (m: string, p1: string | undefined): Mark => (p1 === undefined ? "*" : "+"))
}
// A replacer that throws: the call throws its error (the matches are found first, then the replacer runs per match).
export function throwOnB(s: string): string {
  return s.replace(/a|b/g, (m: string, off: number) => {
    if (m === "b") throw new Error(`b at ${off}`)
    return `${off}`
  })
}
