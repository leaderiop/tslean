/** T-P6-773: what is left of a union of three when a test takes one away, and `+` of two values in a branch that never runs. */

const size = (x: string): number => x.length
const twice = <T extends string | number>(x: T): number => typeof x === "string" ? size(x + x) : 7
export const g1 = (n: number): number => twice(n) + twice("ab")
type W3 = string | number | boolean
const cls = (x: number | boolean): number => typeof x === "number" ? x : x ? -1 : -2
const g3 = (n: number): W3 => n > 20 ? true : n > 1 ? "a" : n
const two = <T extends W3 | null>(t: T): number => { if (typeof t === "string" || t === null) return 50; return cls(t) }
export const g4 = (n: number): number => two(g3(n))
type Sh = { readonly k: "c"; readonly r: number } | { readonly k: "s"; readonly w: number } | { readonly k: "p" } | { readonly k: "q" }
type S3 = Exclude<Sh, { readonly k: "q" }>
const area = (s: Exclude<Sh, { readonly k: "c" }>): number => s.k === "s" ? s.w * 2 : s.k === "p" ? -1 : -2
const mk = (n: number): S3 => n > 20 ? { k: "s", w: n } : n > 1 ? { k: "c", r: n } : { k: "p" }
const rest = <T extends Sh>(t: T): number => { if (t.k === "c") return 50; return area(t) }
export const g6 = (n: number): number => rest(mk(n))
