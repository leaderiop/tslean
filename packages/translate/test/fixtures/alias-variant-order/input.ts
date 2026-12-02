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
