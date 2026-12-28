import type { Lit, Neg } from "./base.ts"
export type E = Lit | Neg
export const ev = (e: E): number => (e.k === "l" ? e.n : -1 * ev(e.of))
export interface L { readonly v: number; readonly next: L | null }
export const sumL = (l: L): number => l.v + (l.next === null ? 0 : sumL(l.next))
export interface Tree<T> { readonly v: T; readonly kids: readonly Tree<T>[] }
export const sumT = (t: Tree<number>): number => t.kids.reduce((a, k) => a + sumT(k), t.v)
/** Only the module that declares a generic type names its recursive instantiations (T-P6-413), so the equal one is here. */
export interface Node<U> { readonly kids: readonly Node<U>[]; readonly v: U }
export const count = (t: Node<number>): number => t.kids.reduce((a, k) => a + count(k), 1)
export const lengths = (t: Node<string>): number => t.kids.reduce((a, k) => a + lengths(k), t.v.length)
export const generic = (n: number): number => { const t: Tree<number> = { v: n, kids: [{ v: 1, kids: [] }] }; const u: Node<number> = t; const s: Node<string> = { v: "ab", kids: [] }; return sumT(u) * 100 + count(t) * 10 + lengths(s) }
/** Told apart from `Q` of `o.ts` by one literal. */
export type P = { readonly t: "x"; readonly n: number } | { readonly t: "y"; readonly in: P }
export const pv = (p: P): number => (p.t === "x" ? p.n : pv(p.in) + 1)
/** A union that holds itself directly, in a list. */
export type Doc = { readonly t: "text"; readonly s: string } | { readonly t: "all"; readonly docs: readonly Doc[] }
export const width = (d: Doc): number => (d.t === "text" ? d.s.length : d.docs.reduce((a, x) => a + width(x), 0))
/** Two that name each other: `Even` and `Odd` differ by their field. */
export interface Even { readonly n: number; readonly odd: Odd | null }
export interface Odd { readonly m: number; readonly even: Even | null }
export const evens = (e: Even): number => e.n + (e.odd === null ? 0 : e.odd.m * 10 + (e.odd.even === null ? 0 : evens(e.odd.even)))
/** No other module declares it. */
export interface Alone { readonly alone: number; readonly up: Alone | null }
export const alone = (a: Alone): number => a.alone + (a.up === null ? 0 : alone(a.up))
