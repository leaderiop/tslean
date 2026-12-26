import type { Field, HoldsNamed, HoldsPrim, Named, Nested, Nullable, Pair, Prim, Table, Tagged, TaggedByKind, Version, WithRecord } from "./types.ts"

export function parsePre(s: string, n: number): (string | number)[] {
  return [s, n]
}
export function preOf(n: number): (string | number)[] | undefined {
  return n > 1 ? ["x", n] : undefined
}
export function first(xs: readonly (string | number)[]): number {
  const x = xs[0]
  if (x === undefined) return 0
  return typeof x === "string" ? x.length : x
}
export const isBig = (v: Version): boolean => v.major > 10 || (v.pre !== undefined && v.pre.length > 1)
export const one: string | number = 7
export const release: Version = { major: 3, pre: ["rc", 1] }

export function fieldOf(v: Field): number {
  return typeof v.f === "string" ? v.f.length : v.f
}
export function nullableOf(v: Nullable): number {
  if (v.f === null) return 0
  return typeof v.f === "string" ? v.f.length : 100
}
export function recordOf(v: WithRecord): number {
  return typeof v.f === "string" ? v.f.length : v.f.depth
}
export function taggedOf(v: Tagged): number {
  return v.t.k === "a" ? v.t.n : -1
}
export function makeTagged(n: number): { readonly k: "a"; readonly n: number } | { readonly k: "b" } {
  return n > 1 ? { k: "a", n } : { k: "b" }
}
export function byKindOf(v: TaggedByKind): number {
  return v.t.kind === "a" ? v.t.m : -2
}
export function nestedOf(v: Nested): number {
  if (v.t.k === "list") return v.t.vs.length
  return typeof v.t.v === "string" ? v.t.v.length : v.t.v
}
export function lookup(v: Table, key: string): number {
  const x = v.m[key]
  if (x === undefined) return 0
  return typeof x === "string" ? x.length : x
}
export function pairOf(v: Pair): number {
  const x = v.p[0]
  return (typeof x === "string" ? x.length : x) + v.p[1]
}
export function swap(p: readonly [string | number, number]): [number, string | number] {
  return [p[1], p[0]]
}
export function namedOf(v: HoldsNamed): number {
  return v.h.k === "c" ? v.h.n : -3
}
export function makeNamed(n: number): Named {
  return n > 1 ? { k: "c", n } : { k: "d" }
}
export function primOf(v: HoldsPrim): number {
  return typeof v.p === "string" ? v.p.length : 200
}
export function makePrim(n: number): Prim {
  return n > 1 ? "s" : true
}
