// T-P6-346: what stays refused where a conditional spread decides the tag.
const positive = (n: number): number => { if (n <= 0) throw new Error("not positive"); return n }
type V = { readonly t: "a"; readonly n: number; readonly m?: number } | { readonly t: "b"; readonly n: number; readonly m?: number }
/** 128 ways through the conditionals. */
export const manyWays = (n: number, x: boolean): V => ({ n: positive(n), ...(x ? { m: 1 } : {}), ...(x ? { m: 2 } : {}), ...(x ? { m: 3 } : {}), ...(x ? { m: 4 } : {}), ...(x ? { m: 5 } : {}), ...(x ? { m: 6 } : {}), ...(x ? { t: "a" } : { t: "b" }) })
/** 64 ways: accepted. */
export const mostWays = (n: number, x: boolean): V => ({ n: positive(n), ...(x ? { m: 1 } : {}), ...(x ? { m: 2 } : {}), ...(x ? { m: 3 } : {}), ...(x ? { m: 4 } : {}), ...(x ? { m: 5 } : {}), ...(x ? { t: "a" } : { t: "b" }) })
/** An excess key of `o` would be the `m` of the variant. */
export const excess = (o: { readonly n: number }, x: boolean): V => ({ ...o, ...(positive(o.n) > 1 && x ? { t: "a" } : { t: "b" }) })
/** The value of `o` may have an `m`, which the type hides. */
type N = { readonly t: "a"; readonly n: number } | { readonly t: "b"; readonly n: number }
export const hidden = (o: { readonly n: number }, x: boolean): number => { const v: N = { ...o, n: positive(o.n), ...(x ? { t: "a" } : { t: "b" }) }; const w: V = v; return w.t === "a" ? w.m ?? 0 : w.m ?? 1 }
/** The variant "b" does not declare the `m` that `o` gives it. */
type P = { readonly t: "a"; readonly n: number; readonly m: number } | { readonly t: "b"; readonly n: number }
export const ofTheOther = (n: number, x: boolean): number => { const o = { n: 1, m: 1 }; const v: P = { ...o, n: positive(n), ...(x ? { t: "a" } : { t: "b" }) }; const w: V = v; return w.t === "a" ? w.m ?? 0 : w.m ?? 1 }
/** A type predicate adds the `m` that the record does not have: which of the two is the last one is not known. */
interface Bare { readonly n: number }
const hasM = (b: Bare): b is Bare & { readonly m?: number } => b.n > 1
export const claimedLater = (n: number, x: boolean): number => { const b: Bare = { n }; if (!hasM(b)) return 0; const v: V = { m: 1, ...b, n: positive(n), ...(x ? { t: "a" } : { t: "b" }) }; return v.t === "a" ? v.m ?? 0 : v.m ?? 1 }
/** The key `v` is a number in one variant and a text in the other: a property is written once and lands at one type. */
type Two = { readonly t: "a"; readonly n: number; readonly v: number } | { readonly t: "b"; readonly n: number; readonly v: string }
export const twoTypes = (n: number, x: boolean): number => { const w: Two = { n: positive(n), ...(x ? { t: "a", v: 1 } : { t: "b", v: "text" }) }; return w.t === "a" ? w.v : w.v.length }
/** The value of `u` may have no `t`, and the tag before it then stands: no side of the conditional names the variant. */
type Three = { readonly t: "a"; readonly n: number } | { readonly t: "b"; readonly n: number } | { readonly t: "c"; readonly n: number }
export const optionalTag = (n: number, x: boolean): string => { const u: { readonly t?: "a" } = x ? { t: "a" } : {}; const v: Three = { ...(n > 2 ? { t: "b" } : { t: "c" }), ...u, n: positive(n) }; return v.t }
