// T-P6-176: a map whose values are narrower than the declared map's: one variant of a tagged union, alone or beside a nil.
// The checker types the map by what it is built from (`Map<string, { _tag: "A" }>`); the value lands at the declared map.

export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export type Table = ReadonlyMap<string, U>
export interface Holder {
  readonly m: ReadonlyMap<string, U>
}
/** A record of another declaration that is a value of the variant `A`. */
export interface Apart {
  readonly _tag: "A"
  readonly a: number
}

// The variant alone. An entry written twice keeps its first place and its last value.
export const one = (n: number): ReadonlyMap<string, U> => new Map([["k", { _tag: "A", a: n }]])
export const ordered = (n: number): ReadonlyMap<string, U> => new Map([["2", { _tag: "A", a: n }], ["1", { _tag: "A", a: 1 }], ["2", { _tag: "A", a: 7 }]])
export const numberKeys = (n: number): ReadonlyMap<number, U> => new Map([[2, { _tag: "A", a: n }], [1, { _tag: "A", a: 1 }]])
export const booleanKeys = (n: number): ReadonlyMap<boolean, U> => new Map([[n > 0, { _tag: "A", a: n }]])
export const mutableResult = (n: number): Map<string, U> => new Map([["k", { _tag: "A", a: n }]])

// Beside a nil.
export const withUndefined = (n: number): ReadonlyMap<string, U | undefined> => new Map([["k", n > 0 ? { _tag: "A", a: n } : undefined]])
export const withNull = (n: number): ReadonlyMap<string, U | null> => new Map([["k", n > 0 ? { _tag: "A", a: n } : null]])
export const withBoth = (n: number): ReadonlyMap<string, U | null | undefined> => new Map([["k", n > 0 ? { _tag: "A", a: n } : n === 0 ? null : undefined]])
// Only the nil: nothing in the map names the union.
export const onlyUndefined = (n: number): ReadonlyMap<number, U | undefined> => new Map([[n, undefined]])
export const onlyNull = (n: number): ReadonlyMap<number, U | null> => new Map([[n, null]])

// The other places that give the declared map.
export function annotated(n: number): number {
  const m: ReadonlyMap<string, U> = new Map([["k", { _tag: "A", a: n }]])
  const u = m.get("k")
  return u !== undefined && u._tag === "A" ? u.a : -100
}
export function annotatedNil(n: number): number {
  const m: ReadonlyMap<string, U | undefined> = new Map([["k", undefined]])
  return m.size + n
}
function tagIn(m: ReadonlyMap<string, U>): string {
  const u = m.get("k")
  return u === undefined ? "undefined" : u._tag
}
export const argument = (n: number): string => tagIn(new Map([[n > 0 ? "k" : "l", { _tag: "A", a: n }]]))
export const alias = (n: number): Table => new Map([["k", { _tag: "A", a: n }]])
export const field = (n: number): Holder => ({ m: new Map([["k", { _tag: "A", a: n }]]) })
export const element = (n: number): readonly ReadonlyMap<string, U>[] => [new Map([["k", { _tag: "A", a: n }]])]
export const optional = (n: number): ReadonlyMap<string, U> | undefined => (n > 0 ? new Map([["k", { _tag: "A", a: n }]]) : undefined)
export const nested = (n: number): ReadonlyMap<string, ReadonlyMap<string, U>> => new Map([["k", new Map([["i", { _tag: "A", a: n }]])]])
export const lists = (n: number): ReadonlyMap<string, readonly U[]> => new Map([["k", [{ _tag: "A", a: n }]]])
export const mapped = (n: number): ReadonlyMap<number, U> => new Map([n, 5].map((x) => [x, { _tag: "A" as const, a: x }]))
export const TABLE: ReadonlyMap<string, U> = new Map([["k", { _tag: "A", a: 1 }]])
export const readTable = (n: number): number => TABLE.size + n
/** A function of fewer parameters than the map's value type, called with both. */
export function callback(n: number): number {
  const m: ReadonlyMap<string, (a: number, b: number) => number> = new Map([["k", (a: number) => a + 1]])
  const f = m.get("k")
  return f === undefined ? -100 : f(n, 5)
}

// A string-keyed plain object.
export const plainObject = (n: number): Readonly<Record<string, U>> => Object.fromEntries([["b", { _tag: "A", a: n }], ["1", { _tag: "A", a: 1 }]])
export const plainPassed = (r: Readonly<Record<string, Apart>>): Readonly<Record<string, U | undefined>> => r

// A map that is not a literal: read once, its entries kept in their order.
const made = (n: number): ReadonlyMap<string, Apart> => new Map([["x", { _tag: "A", a: n }], ["c", { _tag: "A", a: 1 }]])
export const called = (n: number): ReadonlyMap<string, U> => made(n)
export const passed = (m: ReadonlyMap<string, Apart>): ReadonlyMap<string, U> => m
export const copied = (m: ReadonlyMap<string, Apart>): ReadonlyMap<string, U> => new Map(m)
export const widened = (m: ReadonlyMap<string, number>): ReadonlyMap<string, number | null> => m

// A mutable map written under one name only: before it lands at the wider type, or after.
export function writtenBefore(n: number): ReadonlyMap<string, U> {
  const s = new Map<string, Apart>()
  s.set("z", { _tag: "A", a: n })
  s.set("k", { _tag: "A", a: 1 })
  return s
}
export function writtenAfter(n: number): ReadonlyMap<string, U> {
  const w: Map<string, U> = new Map([["z", { _tag: "A", a: n }]])
  w.set("k", { _tag: "B", b: "bee" })
  return w
}

// Control: the map already has the declared type.
export const whole = (u: U): ReadonlyMap<string, U> => new Map([["k", u]])
