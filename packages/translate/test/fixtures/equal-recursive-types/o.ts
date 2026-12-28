import type { Lit, Neg } from "./base.ts"
export type F = Neg | Lit
export const fv = (e: F): number => (e.k === "l" ? e.n + 1 : fv(e.of) * 2)
export interface R { readonly next: R | null; readonly v: number }
export const lenR = (r: R): number => 1 + (r.next === null ? 0 : lenR(r.next))
export type Q = { readonly t: "x"; readonly n: number } | { readonly t: "z"; readonly in: Q }
export const qv = (q: Q): number => (q.t === "x" ? q.n * 10 : qv(q.in) + 5)
/** `L` unrolled once more is the same type. */
export interface Twice { readonly v: number; readonly next: { readonly v: number; readonly next: Twice | null } | null }
export const lenTwice = (t: Twice): number => (t.next === null ? 1 : t.next.next === null ? 2 : 2 + lenTwice(t.next.next))
export type Page = { readonly t: "all"; readonly docs: readonly Page[] } | { readonly t: "text"; readonly s: string }
export const pages = (d: Page): number => (d.t === "text" ? 1 : d.docs.reduce((a, x) => a + pages(x), 1))
export interface Right { readonly m: number; readonly even: Left | null }
export interface Left { readonly n: number; readonly odd: Right | null }
export const lefts = (e: Left): number => 1 + (e.odd === null || e.odd.even === null ? 0 : lefts(e.odd.even))
