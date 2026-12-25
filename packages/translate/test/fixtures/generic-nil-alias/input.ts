// T-P6-154: a value of a union written through a generic alias of a nil, or with its nils taken away, is a value of the union:
// each function hands one spelling to another.

export type Maybe<T> = T | undefined
export type OrNull<T> = T | null
export type Strip<T> = T extends null | undefined ? never : T
export type A10 = { readonly k: "x"; readonly v: number; readonly n?: A11 } | { readonly k: "y" }
export type A11 = Maybe<A10>
export type NullA = OrNull<A10>
export type BothA = OrNull<A11>
export type Bare = NonNullable<A11>
export type Excluded = Exclude<BothA, null>
export type Stripped = Strip<BothA>
export type Res<T> = { readonly r: "ok"; readonly v: T } | { readonly r: "no" }
export type NumRes = Res<number>
export type NullNum = OrNull<Res<number>>
export interface I1 { readonly w: "one"; readonly v: number }
export interface I2 { readonly w: "two" }
export type R = I1 | I2
export type S = I2 | I1
export type OptS = Maybe<S>
export type Tree = { readonly o: "node"; readonly l: Tree | null; readonly r: Maybe<Tree> } | { readonly o: "leaf"; readonly v: number }

export const textOf = (v: A10): string => (v.k === "x" ? "x" : "y")

/** The example of the task: the field is at the union, and so is its default. */
export const orElse = (v: A10, d: A10): string => textOf(v.k === "x" ? v.n ?? d : d)
export const undefOf = (v: A11): boolean => v === undefined
export const narrowed = (v: A11): string => (v === undefined ? "none" : textOf(v))
export const nullNarrowed = (v: NullA): string => (v === null ? "none" : textOf(v))
export const bothNarrowed = (v: BothA): string => (v === undefined ? "undefined" : v === null ? "null" : textOf(v))
export const bothDefault = (v: BothA, d: A10): string => textOf(v ?? d)
export const inPlace = (v: A10 | null): string => nullNarrowed(v)
export const generic = (v: Maybe<A10>): string => narrowed(v)
export const bare = (v: Bare): string => textOf(v)
export const stripped = (v: Stripped): string => bare(v)
export const excluded = (v: Excluded): string => narrowed(v)
export const lifted = (v: A10): string => narrowed(v) + nullNarrowed(v) + excluded(v)
export function built(n: number): A11 {
  if (n > 0) return { k: "x", v: n }
  if (n === 0) return { k: "y" }
  return undefined
}
export const relayed = (n: number): string => narrowed(built(n))

export const okOf = (v: NumRes): number => (v.r === "ok" ? v.v : -1)
export const okOrNull = (v: NullNum): number => (v === null ? -2 : okOf(v))
export const okPlace = (v: Res<number>): number => okOf(v)

export const tagOf = (v: R): string => v.w
export const reordered = (v: S): string => tagOf(v)
export const optReordered = (v: OptS): string => (v === undefined ? "none" : tagOf(v))

export function sum(t: Tree): number {
  if (t.o === "leaf") return t.v
  const l = t.l === null ? 0 : sum(t.l)
  return t.r === undefined ? l : l + sum(t.r)
}
