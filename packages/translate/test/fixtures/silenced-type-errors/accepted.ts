// T-P6-740: the same forms where the types fit, or where a comment silences an error that changes nothing.

const NS: readonly number[] = [3, 1, 2]
type Way = "up" | "down"
type By = (a: number, b: number) => -1 | 0 | 1
const by: By = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const text = (n: number): string | undefined => (n > 0 ? "3" : undefined)
const orNull = (n: number): string | null => (n > 1 ? "3" : null)

export function sameTexts(n: number): boolean {
  return text(n) === "3"
}
export function twoOptionals(n: number): boolean {
  // Absent in two ways is not the same.
  return text(n) === orNull(n)
}
export function noSuchText(n: number): boolean {
  const e: Way = n > 0 ? "up" : "down"
  // @ts-ignore
  return e === "left"
}
export function noSuchNumber(n: number): boolean {
  const e = n > 0 ? 1 : 2
  // @ts-ignore
  return e === 3
}
export function cases(n: number): number {
  switch (text(n)) { case "3": return 1; default: return 2 }
}
export function truthCases(n: number): number {
  switch (n > 0) { case true: return 1; case false: return 2 }
}
export function numberCases(n: number): number {
  switch (n) { case 0: return 1; case 30: return 2; default: return 3 }
}
export function lengthThroughChain(n: number): number {
  return text(n)?.length ?? 9
}
export function lengthOfOne(n: number): number {
  const e = text(n)
  return e === undefined ? 9 : e.length
}
export function splitAtWay(n: number): number {
  const e: Way = n > 0 ? "up" : "down"
  return "1up2up3".split(e).length
}
export function sortedBy(n: number): number {
  return NS.toSorted(by)[n] ?? 0
}
export function defaultOfText(n: number): boolean {
  const e = n > 0 ? "3" : "ab"
  return (e ?? 9) === "3"
}
export function defaultOfTruth(n: number): boolean {
  const e = n > 0
  return e ?? 9
}
export function splitWithLimit(n: number): number {
  return "a,b,c".split(",", 2).length + "abc".split("").length
}
type Inner = { readonly v?: number }
const inner = (n: number): Inner | undefined => (n > 1 ? { v: n } : n > 0 ? {} : undefined)
export function throughChain(n: number): number {
  return inner(n)?.v ?? 9
}
export function throughTest(n: number): number {
  const e = inner(n)
  return e === undefined ? 7 : (e.v ?? 8)
}
export function overMap(n: number): number {
  const m: ReadonlyMap<string, number> = new Map([["a", n], ["b", 2]])
  let c = 0
  for (const entry of m) c += entry[1]
  return c
}
export function noLabel(n: number): number {
  const e = n > 0 ? n : null
  switch (e) { case null: return 5; case 1: return 6; default: return 7 }
}
type Order = 0
export function sortedByOrder(n: number): number {
  const same = (_a: number, _b: number): Order => 0
  return [n, 5, 3].toSorted(same)[0] ?? 0
}
type Name = string
export function namedKeys(n: number): number {
  const e: ReadonlySet<"a" | "b"> = new Set(n > 0 ? ["a"] : ["a", "b"])
  const x: ReadonlySet<string> = e
  const m: ReadonlyMap<Name, number> = new Map([["a", n]])
  const y: ReadonlyMap<string, number> = m
  let c = 0
  for (const k of x) if (k !== "") c++
  return c + (y.get("a") ?? 0)
}
interface Box<T> { readonly held: T }
const boxed = <T>(held: T): Box<T> => ({ held })
const opened = <T>(b: Box<T>): T => b.held
/** Each call has a box of its own. */
export function boxes(n: number): number {
  const d: Readonly<Record<string, number>> = { a: n }
  const m: ReadonlyMap<string, number> = new Map([["a", n], ["b", 2]])
  const k: ReadonlyMap<number, number> = new Map([[n, 5]])
  return (opened(boxed(d))["a"] ?? 0) + opened(boxed(m)).size + (opened(boxed(k)).get(n) ?? 0) + opened(boxed(n)) + opened(boxed("abc")).length
}
/** -0 for 0, and 0 for 1. */
const zeros = (n: number): number => (n > 1 ? n : n > 0 ? 0 : -0)
export function zeroLabel(n: number): number {
  switch (zeros(n)) { case 0: return 1; case 2: return 2; default: return 3 }
}
export function zeroTag(n: number): number {
  const e: { readonly tag: 0 | 1 } = { tag: n > 1 ? 1 : n > 0 ? 0 : -0 }
  if (e.tag === 0) return 1
  switch (e.tag) { case 1: return 2 }
}
export function zeroTagLabel(n: number): number {
  const e: { readonly tag: 0 | 1 } = { tag: n > 1 ? 1 : n > 0 ? 0 : -0 }
  switch (e.tag) { case 0: return 1; case 1: return 2 }
}
export function readsNothing(n: number): number {
  const e = (): number => n
  const f: (x: undefined) => number = e
  return f(undefined)
}
type Id = number
export function idKeys(n: number): number {
  const e: ReadonlySet<Id> = new Set([n, 2])
  const x: ReadonlySet<number> = e
  let c = 0
  for (const k of x) c += k
  return c
}
