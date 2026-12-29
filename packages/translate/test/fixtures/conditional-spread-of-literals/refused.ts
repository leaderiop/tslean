// T-P6-287: an object literal that spreads one of two literals, where its tag is not one the program fixes, or where a source
// beside the conditional calls something. `tagOfValue` and `tagOfTest` are refused in the translator (T-P6-338).
import type { B, H, L, V, VA } from "./input.ts"

const positive = (n: number): number => { if (n <= 0) throw new Error("not positive"); return n }
const counted = (n: number): { readonly n: number } => ({ n: positive(n) })

export const mayFailFirst = (n: number, x: boolean): V => ({ n: positive(n), ...(x ? { k: "a" } : { k: "b" }) })
export const mayFailInList = (n: number, x: boolean): L => ({ n: 1, f: [positive(n)], ...(x ? { k: "a" } : { k: "b" }) })
export const mayFailInRecord = (n: number, x: boolean): H => ({ r: { a: positive(n), b: x }, ...(x ? { k: "a" } : { k: "b" }) })
export const mayFailInSpread = (n: number, x: boolean): V => ({ ...counted(n), ...(x ? { k: "a" } : { k: "b" }) })
export const mayFailInTest = (n: number, x: boolean): V => ({ ...(positive(n) > 5 ? { n: 1 } : { n: 2 }), ...(x ? { k: "a" } : { k: "b" }) })
export const mayFailInThen = (n: number, x: boolean, y: boolean): V => ({ ...(y ? { n: positive(n) } : { n: 2 }), ...(x ? { k: "a" } : { k: "b" }) })
export const mayFailInElse = (n: number, x: boolean, y: boolean): V => ({ ...(y ? { n: 1 } : { n: positive(n) }), ...(x ? { k: "a" } : { k: "b" }) })
export const tagOfValue = (t: "a" | "b", x: boolean): V => ({ k: t, ...(x ? { n: 1 } : { n: 2 }) })
export const tagOfSide = (t: "a" | "b", x: boolean): V => ({ n: 1, ...(x ? { k: t } : { k: "c" }) })
export const tagOfSideOrBase = (a: VA, t: "b" | "c", x: boolean): V => ({ ...a, ...(x ? { k: t } : {}) })
export const tagOfTest = (x: boolean, y: boolean): B => ({ ok: y, ...(x ? { n: 1 } : { n: 2 }) })
export const noRecord = (x: boolean): number => ({ a: 1, ...(x ? { b: x, c: 1 } : { b: false }) }).a
export const andThen = (x: boolean): { readonly a: number; readonly b: boolean } => ({ a: 1, b: false, ...(x && { b: x }) })
// A call, a function or an assertion beside the conditional would be written in both arms (`literalAtUnion`).
type F = { readonly k: "a"; readonly f: (y: number) => number } | { readonly k: "b"; readonly f: (y: number) => number }
const holds = (n: number): boolean => { if (n <= 0) throw new Error("no test"); return n > 5 }
export function tagClosure(n: number, x: boolean): number { const v: F = { f: (y) => y + n, ...(x ? { k: "a" } : { k: "b" }) }; if (v.k === "a") { const f = v.f; return f(1) } const g = v.f; return g(2) }
export function tagFunction(ns: readonly number[], x: boolean): L { return { n: 1, ...(x ? { k: "a" } : { k: "b" }), f: ns.map((y) => y + 1) } }
export function tagAssumed(n: number | undefined, x: boolean): V { return { ...(x ? { k: "a" } : { k: "b" }), n: n! } }
export function tagOrder(t: number, n: number): V { return { ...(holds(t) ? { k: "a" } : { k: "b" }), n: positive(n) } }
// Control: the value of the property is bound before the literal.
export const boundFirst = (m: number, x: boolean): V => { const n = positive(m); return { n, ...(x ? { k: "a" } : { k: "b" }) } }
