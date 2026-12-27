/** T-P6-413: some variants of the union, more than its variants, and its values in a list, a `Map`, a class and a generic. */
import { size, mk, wrap, Holder, Link, type M, type P } from "./formula.ts"
type NotM = Extract<M, { readonly k: "not" }>
type Unary = Exclude<M, { readonly k: "eq" }>
type Wide = M | { readonly k: "x"; readonly n: number }
export const nots = (u: Unary): number => u.k === "not" ? size(u.m) : -1 * size(u.m)
export const useNots = (n: number): number => nots({ k: "neg", m: mk(n) }) + nots({ k: "not", m: wrap(mk(n)) })
export const inner = (x: NotM): M => x.m
export const useInner = (n: number): number => size(inner({ k: "not", m: mk(n) }))
export const wide = (w: Wide): number => w.k === "x" ? w.n : size(w)
export const useWide = (n: number): number => wide({ k: "x", n }) + wide({ k: "eq", n }) + wide(mk(n))
export const cls = (n: number): number => { const h = new Holder(mk(n)); return size(h.m) }
export const link = (n: number): number => { const l = new Link(n, new Link(2, null)); return l.n + (l.next === null ? 0 : l.next.n) }
export const mapped = (n: number): number => { const ms = [1, 2, 3].map((i) => mk(i + n)); return ms.filter((m) => m.k === "eq").length + size({ k: "not", m: ms[0] ?? mk(0) }) }
export const table = (n: number): number => { const t = new Map<string, M>([["a", mk(n)]]); const g = t.get("a"); return g === undefined ? 0 : size(g) }
export const ps = (n: number): number => { const p: P = { m: mk(n), label: "ab" }; const q = { ...p, m: wrap(p.m) }; return size(q.m) + q.label.length }
export const lit = (n: number): number => { const e = { k: "eq" as const, n }; return size(e) + size({ k: "neg", m: e }) }
export const sw = (m: M): string => { switch (m.k) { case "eq": return "e"; case "not": return "n" + sw(m.m); default: return "g" + sw(m.m) } }
export const useSw = (n: number): number => sw({ k: "not", m: { k: "neg", m: mk(n) } }).length
export const gen = <T,>(x: T, f: (x: T) => number): number => f(x)
export const useGen = (n: number): number => gen(mk(n), size) + gen({ m: mk(n), label: "" } as P, (p) => size(p.m))
export const thrown = (n: number): number => { const m = n > 1 ? mk(n) : undefined; return m?.k === "eq" ? m.n : 0 }
