/** T-P6-413: a recursive union, and classes that hold it or themselves. */
export type M = { readonly k: "eq"; readonly n: number } | { readonly k: "not"; readonly m: M } | { readonly k: "neg"; readonly m: M }
export interface P { readonly m: M; readonly label: string }
export class Holder { readonly m: M; constructor(m: M) { this.m = m } size(): number { return this.m.k === "eq" ? 1 : 2 } }
export class Link { readonly n: number; readonly next: Link | null; constructor(n: number, next: Link | null) { this.n = n; this.next = next } }
export const size = (m: M): number => m.k === "eq" ? m.n : m.k === "not" ? 1 + size(m.m) : 10 + size(m.m)
export const mk = (n: number): M => ({ k: "eq", n })
export const wrap = <T extends M>(m: T): M => ({ k: "not", m })
