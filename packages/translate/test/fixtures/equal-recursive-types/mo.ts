import { ev, type E, sumL, type L, pv, width, type Doc, evens, type Even, alone, type Alone } from "./m.ts"
import { fv, type F, lenR, type R, qv, lenTwice, pages, type Page, lefts, type Left } from "./o.ts"
import { gv } from "./third.ts"
const g = (f: F): E => f
const h = (e: E): F => e
export const both = (n: number): number => { const e: E = { k: "g", of: { k: "l", n } }; return ev(e) + 100 * fv(e) + 10000 * gv(e) }
export const across = (n: number): number => ev(g({ k: "g", of: { k: "g", of: { k: "l", n } } })) + fv(h({ k: "g", of: { k: "l", n } }))
export const lists = (n: number): number => { const xs: readonly E[] = [{ k: "l", n }, { k: "g", of: { k: "l", n: 3 } }]; const ys: readonly F[] = xs; return ys.map((y) => fv(y) + ev(y) + gv(y)).reduce((p, q) => p + q, 0) }
export const records = (n: number): number => { const l: L = { v: n, next: { v: 2, next: null } }; const r: R = l; return sumL(r) * 10 + lenR(l) }
export const unrolled = (n: number): number => { const l: L = { v: n, next: { v: 2, next: { v: 3, next: null } } }; return lenTwice(l) * 100 + sumL(l) }
export const nearly = (n: number): number => pv({ t: "y", in: { t: "x", n } }) + qv({ t: "z", in: { t: "x", n } })
export const documents = (n: number): number => { const s = n > 1 ? "abc" : "z"; const d: Doc = { t: "all", docs: [{ t: "text", s }, { t: "text", s: "ab" }] }; const p: Page = d; return width(p) * 10 + pages(d) }
export const mutual = (n: number): number => { const e: Even = { n, odd: { m: 2, even: { n: 3, odd: null } } }; const l: Left = e; return evens(l) * 10 + lefts(e) }
export const nominal = (n: number): number => { const a: Alone = { alone: n, up: { alone: 1, up: null } }; return alone(a) }
export const cast = (n: number): number => { const l: L = { v: n, next: null }; return lenR(l as R) + 10 * n }
