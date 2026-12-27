import { depth, helper, weight } from "./use.ts"
import { twice } from "./holder.ts"
import type { Leaf } from "./leaf.ts"

export interface M { readonly n: number; readonly next: M | null; readonly leaf: Leaf }
export type U = { readonly k: "one"; readonly m: M } | { readonly k: "more"; readonly u: U }

export function size(m: M): number {
  return helper(m.n) + depth(m)
}
export function sizeOf(u: U): number {
  return u.k === "one" ? size(u.m) + weight(u.m.leaf) : twice(sizeOf(u.u))
}
export function atSize(n: number): number {
  const inner: M = { n: 1, next: null, leaf: { v: 1, kids: [] } }
  const u: U = { k: "more", u: { k: "one", m: { n, next: inner, leaf: { v: 2, kids: [{ v: n, kids: [] }] } } } }
  return sizeOf(u)
}
