import type { Field, HoldsNamed, HoldsPrim, Nested, Nullable, Pair, Table, Tagged, TaggedByKind, Version, WithRecord } from "./types.ts"
import { byKindOf, fieldOf, first, isBig, lookup, makeNamed, makePrim, makeTagged, namedOf, nestedOf, nullableOf, one, pairOf, parsePre, preOf, primOf, recordOf, release, swap, taggedOf } from "./shared.ts"

/** The reported forms: the result of an imported function is a field here, and an imported function is a value. */
export function inferred(n: number): number {
  const pre = parsePre("beta", n)
  const v: Version = { major: 1, pre }
  return v.pre === undefined ? 0 : v.pre.length + first(v.pre)
}
export function passed(n: number): boolean {
  const vs: readonly Version[] = [{ major: 1 }, { major: 2, pre: n > 1 ? ["a", n] : ["a"] }]
  return vs.some(isBig)
}
/** The forms that built before. */
export function wrapped(n: number): boolean {
  const vs: readonly Version[] = [{ major: 1 }, { major: n }]
  return vs.some((v) => isBig(v))
}

export function argument(n: number): number {
  const xs: readonly (string | number)[] = n > 1 ? [n] : ["abc"]
  return first(xs)
}
export function optional(n: number): number {
  const pre = preOf(n)
  const v: Version = pre === undefined ? { major: 1 } : { major: 1, pre }
  return v.pre === undefined ? 0 : first(v.pre)
}
export function constant(n: number): number {
  const v: Field = { f: one }
  return fieldOf(v) + n
}
export function constantRecord(n: number): number {
  const vs: readonly Version[] = [release, { major: n }]
  return vs.filter(isBig).length
}
export function field(n: number): number {
  const vs: readonly Field[] = [{ f: "ab" }, { f: n }]
  return vs.map(fieldOf).reduce((a, b) => a + b, 0)
}
export function nullable(n: number): number {
  const vs: readonly Nullable[] = [{ f: null }, { f: n > 1 }, { f: "abc" }]
  return vs.map(nullableOf).reduce((a, b) => a + b, 0)
}
export function record(n: number): number {
  const vs: readonly WithRecord[] = [{ f: "abc" }, { f: { depth: n } }]
  return vs.map(recordOf).reduce((a, b) => a + b, 0)
}
export function tagged(n: number): number {
  const t = makeTagged(n)
  const vs: readonly Tagged[] = [{ t }, { t: { k: "b" } }]
  return vs.map(taggedOf).reduce((a, b) => a + b, 0)
}
export function taggedByKind(n: number): number {
  const vs: readonly TaggedByKind[] = [{ t: { kind: "a", m: n } }, { t: { kind: "b", m: n } }]
  return vs.map(byKindOf).reduce((a, b) => a + b, 0)
}
export function nested(n: number): number {
  const vs: readonly Nested[] = [{ t: { k: "leaf", v: n } }, { t: { k: "list", vs: parsePre("a", n) } }]
  return vs.map(nestedOf).reduce((a, b) => a + b, 0)
}
export function table(n: number): number {
  const v: Table = { m: { a: "xyz", b: n } }
  return lookup(v, "a") + lookup(v, "b") + lookup(v, "c")
}
export function pair(n: number): number {
  const vs: readonly Pair[] = [{ p: ["ab", n] }, { p: [n, 1] }]
  return vs.map(pairOf).reduce((a, b) => a + b, 0)
}
export function tuple(n: number): number {
  const [a, b] = swap(["abcd", n])
  const v: Field = { f: b }
  return a * 10 + fieldOf(v)
}
export function named(n: number): number {
  const h = makeNamed(n)
  const vs: readonly HoldsNamed[] = [{ h }, { h: { k: "d" } }]
  return vs.map(namedOf).reduce((a, b) => a + b, 0)
}
export function prim(n: number): number {
  const p = makePrim(n)
  const vs: readonly HoldsPrim[] = [{ p }, { p: "abc" }]
  return vs.map(primOf).reduce((a, b) => a + b, 0)
}
