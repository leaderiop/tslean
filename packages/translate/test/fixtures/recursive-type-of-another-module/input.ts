/** T-P6-413: each type by a different way of importing it. */
import type { M, Trace, Other, Name } from "./matcher.ts"
import type { Matcher } from "./again.ts"
import * as Ns from "./matcher.ts"
import { depth, total, ofOther, both } from "./matcher.ts"
import { totalSame, type Trace as Trace2 } from "./same.ts"
import { weigh, type Rule } from "./third.ts"
type Local = M
export const viaM = (n: number): number => { const name: Name = { text: "ab" }; const m: M = { _tag: "Not", m: { _tag: "Eq", n, name } }; return depth(m) }
export const viaAll = (n: number): number => { const m: Matcher = { _tag: "All", ms: [{ _tag: "Eq", n, name: { text: "x" } }, { _tag: "Not", m: { _tag: "Eq", n, name: { text: "x" } } }], opts: { deep: true } }; return depth(m) }
export const readM = (m: Ns.M): number => m._tag === "Eq" ? m.n + m.name.text.length : m._tag === "Not" ? 0 : m.opts.deep ? m.ms.length : 9
export const useRead = (n: number): number => readM({ _tag: "Eq", n, name: { text: "abc" } }) + readM({ _tag: "All", ms: [], opts: { deep: false } })
export const strip = (m: Local): M => m._tag === "Not" ? strip(m.m) : m
export const useStrip = (n: number): number => depth(strip({ _tag: "Not", m: { _tag: "Not", m: { _tag: "Eq", n, name: { text: "" } } } }))
export const readT = (n: number): number => { const t: Trace = { n, children: [{ n: 1, children: [] }, { n: 2, children: [] }] }; return total(t) + t.children.length }
export const two = (n: number): number => { const t: Trace2 = { n, children: [] }; return totalSame(t) }
export interface H { readonly m?: M; readonly t: Trace | null }
export const holds = (h: H): number => (h.m === undefined ? 0 : readM(h.m)) + (h.t === null ? 0 : h.t.n)
export const useH = (n: number): number => holds({ t: { n, children: [] } }) + holds({ m: { _tag: "Not", m: { _tag: "Eq", n, name: { text: "q" } } }, t: null })
export const other = (n: number): number => { const o: Other = { m: { _tag: "Eq", n, name: { text: "q" } }, name: { text: "abcd" } }; return ofOther(o) + both([o, { ...o, name: { text: "" } }]) }
export const rule = (n: number): number => { const r: Rule = { when: { _tag: "Eq", n, name: { text: "q" } }, weight: n }; return weigh(r) }
