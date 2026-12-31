// T-P6-740: a comment silences the error of TypeScript, and Lean has no term at the type of the place. Only the declaration is refused.

const NS: readonly number[] = [3, 1, 2]
const absent = (n: number): number | null => (n > 1 ? n : null)

export function textIsNumber(n: number): boolean {
  // @ts-ignore
  return n === "3"
}
export function truthIsNumber(n: number): boolean {
  const e = n > 0
  // @ts-ignore
  return e !== 3
}
export function optionalTextIsNumber(n: number): boolean {
  const e: string | undefined = n > 0 ? "3" : undefined
  // @ts-ignore
  return e === n
}
export function twoOptionals(n: number): boolean {
  const e: string | undefined = n > 0 ? "3" : undefined
  const o: number | null = absent(n)
  // @ts-ignore
  return o === e
}
export function textCaseOfNumber(n: number): number {
  // @ts-ignore
  switch (n) { case "1": return 1; default: return 2 }
}
export function numberCaseOfText(n: number): number {
  const e = n > 0 ? "1" : "2"
  // @ts-ignore
  switch (e) { case 1: return 1; default: return 2 }
}
export function zeroCaseOfText(n: number): number {
  const e = n > 0 ? "" : "0"
  // @ts-ignore
  switch (e) { case 0: return 1; default: return 2 }
}
export function truthCaseOfOptional(n: number): number {
  const e: string | undefined = n > 0 ? "1" : undefined
  // @ts-ignore
  switch (e) { case true: return 1; default: return 2 }
}
export function lengthOfNull(n: number): number {
  const e: string | null = n > 0 ? "ab" : null
  // @ts-ignore
  return e.length
}
export function lengthOfAbsent(n: number): number {
  const e: readonly number[] | undefined = n > 0 ? [n] : undefined
  // @ts-ignore
  return e.length
}
export function fieldOfAbsent(n: number): number {
  const e: { readonly v: number } | undefined = n > 0 ? { v: n } : undefined
  // @ts-ignore
  return e.v
}
export function fieldOfElement(n: number): number {
  const xs: readonly { readonly v: number }[] = n > 0 ? [{ v: n }] : []
  // @ts-ignore
  return xs[0].v
}
export function splitAtNumber(n: number): number {
  // @ts-ignore
  return "a1b".split(n).length
}
export function splitAtNothing(n: number): number {
  const e: string | undefined = n > 0 ? "1" : undefined
  // @ts-ignore
  return "a1b".split(e).length
}
export function sortByTruth(n: number): number {
  // @ts-ignore
  return NS.toSorted((a, b) => a > b)[n] ?? 0
}
export function sortInPlaceByTruth(n: number): number {
  const xs = [3, 1, 2]
  // @ts-ignore
  xs.sort((a, b) => a > b)
  return xs[n] ?? 0
}
/** Node throws. The extraction stopped here with an internal error, for the whole program. */
export function mapByText(e: string | undefined): number {
  // @ts-ignore
  return NS.map(e).length
}
/** Node throws, and a dictionary has the entries of a `Map` in Lean: the loop ran over them. */
export function loopOverDictionary(n: number): number {
  const e: Readonly<Record<string, number>> = { a: n }
  let c = 0
  // @ts-ignore
  for (const x of e) c++
  return c
}
export function spreadOfDictionary(n: number): number {
  const e: Readonly<Record<string, number>> = { a: n }
  // @ts-ignore
  return [...e].length
}
export function splitUpToText(n: number): number {
  // @ts-ignore
  return "a,b,c".split(",", "2").length
}
/** No error: TypeScript lets the limit be absent. The call is an external, of which nothing is known. */
export function splitUpToAbsent(n: number): number {
  return "a,b,c".split(",", n > 0 ? n : undefined).length
}
export function fieldThatMayBeAbsent(n: number): boolean {
  const e: { readonly v?: number } | undefined = n > 0 ? { v: n } : undefined
  // @ts-ignore
  return e.v === undefined
}
export function elementOfAbsent(n: number): boolean {
  const e: readonly number[] | undefined = n > 0 ? [n] : undefined
  // @ts-ignore
  return e[0] === n
}
/** Lean has one type for a dictionary and a `Map`. */
export function dictionaryAsMap(n: number): number | undefined {
  const e: Readonly<Record<string, number>> = { a: n }
  // @ts-ignore
  const m: ReadonlyMap<string, number> = e
  return m.size
}
export function dictionaryInRecord(n: number): number | undefined {
  const e: { readonly d: Readonly<Record<string, number>> } = { d: { a: n } }
  // @ts-ignore
  const m: { readonly d: ReadonlyMap<string, number> } = e
  return m.d.size
}
export function mapAsDictionary(n: number): number | undefined {
  const e: ReadonlyMap<string, number> = new Map([["a", n]])
  // @ts-ignore
  const d: Readonly<Record<string, number>> = e
  return d["a"]
}
export function numbersAsTexts(n: number): string {
  const e: ReadonlySet<number> = new Set([n])
  // @ts-ignore
  const x: ReadonlySet<string> = e
  let s = ""
  for (const k of x) s += k
  return s
}
export function numberKeysAsTexts(n: number): number {
  const e: ReadonlyMap<number, number> = new Map([[n, 7]])
  // @ts-ignore
  const x: ReadonlyMap<string, number> = e
  let c = 0
  for (const entry of x) if (entry[0] !== "") c++
  return c
}
/** Lean has one type for a function of no parameter and one whose parameter is a nil. */
const asksForNull = (n: number): ((x: null) => number) => (x) => (x === null ? n : 7)
export function calledWithNothing(n: number): number {
  // @ts-ignore
  const f: () => number = asksForNull(n)
  return f()
}
type KindA = { readonly kind: "a"; readonly n: number }
type KindB = { readonly kind: "b"; readonly n: number }
export function tagAsOtherTag(n: number): string {
  const e: KindA = { kind: "a", n }
  // @ts-ignore
  const x: KindB = e
  return x.kind
}
export function noTagAsTag(n: number): string {
  const e: { readonly n: number } = { n }
  // @ts-ignore
  const x: KindB = e
  return String(x.kind)
}
export function tagsInAList(n: number): string {
  const e: readonly KindA[] = [{ kind: "a", n }]
  // @ts-ignore
  const x: readonly KindB[] = e
  let c = ""
  for (const y of x) c += y.kind
  return c
}
