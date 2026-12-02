// T-P2-77: a union alias whose member has a nested object field of the shape
// of ANOTHER union's variant maps that field to the variant record whatever
// the two unions' declaration order. A function that narrows the alias then
// refs the alias's own union (no second same-shape union), in both orders and
// on both paths (the TypeScript type and the Schema.Union declaration text).
import * as Schema from "effect/Schema"

// TypeScript form, the union that has the field's record as a member LATER.
export type WU = { _tag: "W"; inner: { _tag: "B"; m: string }; v: number } | { _tag: "Y"; m: number }
export type BU = { _tag: "B"; m: string } | { _tag: "X"; q: boolean }
export const wuOf = (n: number): WU => (n === 0 ? { _tag: "W", inner: { _tag: "B", m: "hey" }, v: 2 } : { _tag: "Y", m: n })
export const wuVal = (n: number): number => {
  const w = wuOf(n)
  return w._tag === "W" ? w.inner.m.length + w.v : w.m
}
export const wuInnerTag = (n: number): string => {
  const w = wuOf(n)
  return w._tag === "W" ? w.inner._tag : "none"
}
export const buOf = (n: number): BU => (n > 0 ? { _tag: "B", m: "bee" } : { _tag: "X", q: n < 0 })
export const buVal = (n: number): number => {
  const b = buOf(n)
  return b._tag === "B" ? b.m.length : b.q ? 1 : 0
}

// TypeScript form, the union that has the field's record as a member FIRST.
export type KU = { _tag: "K"; m: string } | { _tag: "L"; q: boolean }
export type JU = { _tag: "J"; inner: { _tag: "K"; m: string }; v: number } | { _tag: "Z"; m: number }
export const juOf = (n: number): JU => (n === 0 ? { _tag: "J", inner: { _tag: "K", m: "hello" }, v: 3 } : { _tag: "Z", m: n })
export const juVal = (n: number): number => {
  const j = juOf(n)
  return j._tag === "J" ? j.inner.m.length + j.v : j.m
}

// A chain, each union declared after the one that uses its variant: AU's
// field `inner` is a CU variant, and CU's OTHER variant D has a field `e` of
// EU's variant shape, which no object of AU holds. CU mapped early (for AU)
// still gives `e` the EU variant record, as at its own turn.
export type AU = { _tag: "A"; inner: { _tag: "C"; m: string }; v: number } | { _tag: "A2"; m: number }
export type CU = { _tag: "C"; m: string } | { _tag: "D"; e: { _tag: "E"; k: number } }
export type EU = { _tag: "E"; k: number } | { _tag: "F"; f: boolean }
export const auOf = (n: number): AU => (n === 0 ? { _tag: "A", inner: { _tag: "C", m: "cee" }, v: 4 } : { _tag: "A2", m: n })
export const auVal = (n: number): number => {
  const a = auOf(n)
  return a._tag === "A" ? a.inner.m.length + a.v : a.m
}
export const cuOf = (n: number): CU => (n > 0 ? { _tag: "C", m: "c" } : { _tag: "D", e: { _tag: "E", k: n - 1 } })
export const cuVal = (n: number): number => {
  const c = cuOf(n)
  return c._tag === "D" ? c.e.k : c.m.length
}

// A later union alias that is REFUSED (a symbol field) claims nothing: WR's
// field `inner` stays the anonymous record, and WR is not refused with it.
export type WR = { _tag: "WR"; inner: { _tag: "R"; m: string } } | { _tag: "WQ"; n: number }
export type RU = { _tag: "R"; m: string } | { _tag: "Q"; s: symbol }
export const wrOf = (n: number): WR => (n === 0 ? { _tag: "WR", inner: { _tag: "R", m: "arr" } } : { _tag: "WQ", n })
export const wrVal = (n: number): number => {
  const w = wrOf(n)
  return w._tag === "WR" ? w.inner.m.length : w.n
}

// A later union alias refused only after the alias pass (positivity: PU
// recurses through a function field, TSL-E109) claims nothing, in either
// order: WV's and VW's field `inner` stays the anonymous record, as the
// checker path maps the readers' objects once PU and PV are refused. No tag
// is spelled like an alias here (T-P2-78).
export type WV = { _tag: "V1"; inner: { _tag: "P"; m: string } } | { _tag: "V2"; m: number }
export type PU = { _tag: "P"; m: string } | { _tag: "N"; f: (x: PU) => number }
export const wvOf = (n: number): WV => (n === 0 ? { _tag: "V1", inner: { _tag: "P", m: "hey" } } : { _tag: "V2", m: n })
export const wvVal = (n: number): number => {
  const w = wvOf(n)
  return w._tag === "V1" ? w.inner.m.length : w.m
}
export type PV = { _tag: "PQ"; m: string } | { _tag: "NQ"; f: (x: PV) => number }
export type VW = { _tag: "U1"; inner: { _tag: "PQ"; m: string } } | { _tag: "U2"; m: number }
export const vwOf = (n: number): VW => (n === 0 ? { _tag: "U1", inner: { _tag: "PQ", m: "pv" } } : { _tag: "U2", m: n })
export const vwVal = (n: number): number => {
  const w = vwOf(n)
  return w._tag === "U1" ? w.inner.m.length : w.m
}

// A union alias that claims nothing (same tag, other fields) declared
// between the asking alias and the claimant: the claimant is still found.
export type WX = { _tag: "X1"; inner: { _tag: "XB"; m: string } } | { _tag: "X2"; m: number }
export type XU = { _tag: "XB"; k: number } | { _tag: "XQ"; q: boolean }
export type XC = { _tag: "XB"; m: string } | { _tag: "XD"; d: boolean }
export const wxOf = (n: number): WX => (n === 0 ? { _tag: "X1", inner: { _tag: "XB", m: "ex" } } : { _tag: "X2", m: n })
export const wxVal = (n: number): number => {
  const w = wxOf(n)
  return w._tag === "X1" ? w.inner.m.length : w.m
}
export const xuOf = (n: number): XU => (n > 0 ? { _tag: "XB", k: n } : { _tag: "XQ", q: n < 0 })
export const xuVal = (n: number): number => {
  const x = xuOf(n)
  return x._tag === "XB" ? x.k : x.q ? 1 : 0
}

// A boolean-tagged later union claims the field's shape too.
export type WO = { _tag: "O1"; inner: { ok: true; v: number } } | { _tag: "O2"; m: number }
export type OB = { ok: true; v: number } | { ok: false; e: string }
export const woOf = (n: number): WO => (n === 0 ? { _tag: "O1", inner: { ok: true, v: 5 } } : { _tag: "O2", m: n })
export const woVal = (n: number): number => {
  const w = woOf(n)
  return w._tag === "O1" ? w.inner.v : w.m
}

// Two later unions claim the field's shape: the first declared wins, as when
// both are declared first (WC after BC1 and BC2).
export type WB = { _tag: "B1"; inner: { _tag: "BB"; m: string } } | { _tag: "B2"; m: number }
export type BB1 = { _tag: "BB"; m: string } | { _tag: "BX"; q: boolean }
export type BB2 = { _tag: "BB"; m: string } | { _tag: "BY"; r: number }
export const wbOf = (n: number): WB => (n === 0 ? { _tag: "B1", inner: { _tag: "BB", m: "bb" } } : { _tag: "B2", m: n })
export const wbVal = (n: number): number => {
  const w = wbOf(n)
  return w._tag === "B1" ? w.inner.m.length : w.m
}
export type BC1 = { _tag: "BC"; m: string } | { _tag: "BZ"; q: boolean }
export type BC2 = { _tag: "BC"; m: string } | { _tag: "BW"; r: number }
export type WC = { _tag: "C1"; inner: { _tag: "BC"; m: string } } | { _tag: "C2"; m: number }
export const wcOf = (n: number): WC => (n === 0 ? { _tag: "C1", inner: { _tag: "BC", m: "bcc" } } : { _tag: "C2", m: n })
export const wcVal = (n: number): number => {
  const w = wcOf(n)
  return w._tag === "C1" ? w.inner.m.length : w.m
}

// Schema form, the member union LATER: TW's field `inner` is SB, a member of
// SU, which is declared after WS.
const SB = Schema.Struct({ _tag: Schema.Literal("SB"), m: Schema.String })
const SX = Schema.Struct({ _tag: Schema.Literal("SX"), q: Schema.Boolean })
const TW = Schema.Struct({ _tag: Schema.Literal("SW"), inner: SB, v: Schema.Number })
const SY = Schema.Struct({ _tag: Schema.Literal("SY"), m: Schema.Number })
const WS = Schema.Union([TW, SY])
export type WS = typeof WS.Type
const SU = Schema.Union([SB, SX])
export type SU = typeof SU.Type
export const wsOf = (n: number): WS => {
  if (n === 0) return { _tag: "SW", inner: { _tag: "SB", m: "hey!" }, v: n + 2 }
  return { _tag: "SY", m: n }
}
export const wsVal = (n: number): number => {
  const w = wsOf(n)
  return w._tag === "SW" ? w.inner.m.length + w.v : w.m
}
export const wsInnerTag = (n: number): string => {
  const w = wsOf(n)
  return w._tag === "SW" ? w.inner._tag : "none"
}
export const suOf = (n: number): SU => (n > 0 ? { _tag: "SB", m: "b" } : { _tag: "SX", q: n < 0 })
export const suVal = (n: number): number => {
  const s = suOf(n)
  return s._tag === "SB" ? s.m.length : s.q ? 1 : 0
}
