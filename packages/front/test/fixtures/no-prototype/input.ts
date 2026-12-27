import * as other from "./other.ts"

/* Objects without a prototype, and `"toString" in v` of an `unknown` value (T-P6-421): Node answers `false` for one of them. */
export const strIn = (v: unknown): boolean => typeof v === "object" && v !== null && "toString" in v
const all = (): string => "a"

// The object gets to the `in`.
export const inConst = (xs: readonly number[]): boolean => {
  const v: unknown = Object.groupBy(xs, all)
  return typeof v === "object" && v !== null && "toString" in v
}
export const inArgument = (xs: readonly number[]): boolean => strIn(Object.groupBy(xs, (x: number): string => String(x)))
export const inDictionary = (xs: readonly number[]): boolean => {
  const g: Readonly<Record<string, unknown>> = Object.groupBy(xs, all)
  return strIn(g)
}
export const inPartial = (xs: readonly number[]): boolean => {
  const g: Partial<Record<string, readonly number[]>> = Object.groupBy(xs, all)
  return strIn(g)
}
export const ofSet = (n: number): boolean => strIn(Object.groupBy(new Set([n]), all))
const by = <T>(xs: readonly T[], k: (x: T) => string): unknown => Object.groupBy(xs, k)
export const inGeneric = (xs: readonly number[]): boolean => strIn(by(xs, all))
export const inField = (xs: readonly number[]): boolean => {
  const h: { readonly m: unknown } = { m: Object.groupBy(xs, all) }
  return strIn(h.m)
}
export const inElement = (xs: readonly number[]): boolean => [Object.groupBy(xs, all)].some((g) => strIn(g))
export const inTuple = (xs: readonly number[]): boolean => {
  const t: readonly [number, unknown] = [1, Object.groupBy(xs, all)]
  return strIn(t[1])
}
export const inUnion = (xs: readonly number[]): boolean => strIn(Object.groupBy(xs, (x) => (x > 0 ? "a" : "b")))
export const inAssignment = (xs: readonly number[]): boolean => {
  let v: unknown = 1
  v = Object.groupBy(xs, all)
  return strIn(v)
}
export const inPush = (xs: readonly number[]): boolean => {
  const l: Readonly<Record<string, unknown>>[] = []
  l.push(Object.groupBy(xs, all))
  return l.some((g) => strIn(g))
}
export const inLoop = (xs: readonly number[]): boolean => {
  for (const g of [Object.groupBy(xs, all)]) if (strIn(g)) return true
  return false
}
export const inLocalFunction = (xs: readonly number[]): boolean => {
  const ask = (v: unknown): boolean => strIn(v)
  return ask(Object.groupBy(xs, all))
}
export const inCallbacks = (xs: readonly number[]): readonly boolean[] => [1].map(() => Object.groupBy(xs, all)).map(strIn)
export const inBranch = (xs: readonly number[], c: boolean): boolean => strIn(c ? {} : Object.groupBy(xs, all))
export const inMap = (xs: readonly number[]): boolean => strIn(new Map([["k", Object.groupBy(xs, all)]]).get("k"))
export const inConstant = Object.groupBy([1, 2], all)
export const ofConstant = (): boolean => strIn(inConstant)

// It does not: read by key or through its entries, answered, handed to `Object.hasOwn`, copied into an ordinary object.
export const byKey = (xs: readonly number[]): number => Object.groupBy(xs, all)["a"]?.length ?? 0
export const byEntries = (xs: readonly number[]): readonly string[] => Object.entries(Object.groupBy(xs, all)).map(([k]) => k)
export const answered = (xs: readonly number[]): Partial<Record<string, readonly number[]>> => Object.groupBy(xs, all)
export const owned = (xs: readonly number[]): boolean => {
  const v: unknown = Object.groupBy(xs, all)
  return typeof v === "object" && v !== null && Object.hasOwn(v, "a")
}
export const itsGroup = (xs: readonly number[]): boolean => strIn(Object.groupBy(xs, all)["a"])
export const anotherValue = (xs: readonly number[], v: unknown): number => (strIn(v) ? 1 : (Object.groupBy(xs, all)["a"]?.length ?? 0))

// Ordinary objects.
export const copied = (xs: readonly number[]): boolean => strIn(Object.fromEntries(Object.entries(Object.groupBy(xs, all)).map(([k, g]): [string, number] => [k, g?.length ?? 0])))
export const parsed = (text: string): boolean => strIn(JSON.parse(text))
export const literal = (): boolean => strIn({ a: 1 })

// The other ways to such an object, each refused for a reason of its own.
export const created = (): boolean => strIn(Object.create(null))
export const createdFrom = (): boolean => strIn(Object.create({ x: 1 }))
export const taken = (): boolean => strIn(Object.setPrototypeOf({}, null))
export const written = (): boolean => strIn({ __proto__: null })
export const matched = (s: string): boolean => strIn(/(?<n>a)/.exec(s)?.groups)
export const space = (): boolean => strIn(other)
export const ofModule = (): boolean => strIn(import.meta)
