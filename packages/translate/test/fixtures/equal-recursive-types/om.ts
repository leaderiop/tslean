import { gv, type G } from "./third.ts"
import { fv, type F, lenR, type R, pages, type Page, lefts, type Left } from "./o.ts"
import { ev, type E, sumL, type L, width, type Doc, evens, type Even } from "./m.ts"
const g = (f: F): E => f
const h = (e: E): G => e
export const both = (n: number): number => { const e: F = { k: "g", of: { k: "l", n } }; return ev(e) + 100 * fv(e) + 10000 * gv(e) }
export const across = (n: number): number => ev(g({ k: "g", of: { k: "g", of: { k: "l", n } } })) + fv(h({ k: "g", of: { k: "l", n } }))
export const lists = (n: number): number => { const xs: readonly G[] = [{ k: "l", n }, { k: "g", of: { k: "l", n: 3 } }]; const ys: readonly F[] = xs; return ys.map((y) => fv(y) + ev(y) + gv(y)).reduce((p, q) => p + q, 0) }
export const records = (n: number): number => { const r: R = { v: n, next: { v: 2, next: null } }; const l: L = r; return sumL(r) * 10 + lenR(l) }
export const documents = (n: number): number => { const s = n > 1 ? "abc" : "z"; const p: Page = { t: "all", docs: [{ t: "text", s }, { t: "text", s: "ab" }] }; const d: Doc = p; return width(d) * 10 + pages(p) }
export const mutual = (n: number): number => { const l: Left = { n, odd: { m: 2, even: { n: 3, odd: null } } }; const e: Even = l; return evens(l) * 10 + lefts(e) }
