// T-P2-62: a Schema.Union alias mapped from its declaration TEXT whose member
// has a nested schema record as a field (a Schema.Struct or a
// Schema.TaggedStruct const). The nested field's record must be the one the
// checker path gives that field's type, so a function that narrows a value of
// the alias refs the alias's own union (no second same-shape union).
import * as Schema from "effect/Schema"

// Struct fields. SB is also a member of the text-mapped union BU, so the
// checker path gives the type of `inner` BU's variant record `BUB`.
const SB = Schema.Struct({ _tag: Schema.Literal("B"), m: Schema.String })
const SX = Schema.Struct({ _tag: Schema.Literal("X"), q: Schema.Boolean })
const BU = Schema.Union([SB, SX])
export type BU = typeof BU.Type
export const buOf = (n: number): BU => (n > 0 ? { _tag: "B", m: "bee" } : { _tag: "X", q: n < 0 })
export const buVal = (n: number): number => {
  const b = buOf(n)
  return b._tag === "B" ? b.m.length : b.q ? 1 : 0
}
const TW = Schema.Struct({ _tag: Schema.Literal("W"), inner: SB, v: Schema.Number })
const SY = Schema.Struct({ _tag: Schema.Literal("Y"), m: Schema.Number })
const WU = Schema.Union([TW, SY])
export type WU = typeof WU.Type
export const wuOf = (n: number): WU => {
  if (n === 0) return { _tag: "W", inner: { _tag: "B", m: "hey" }, v: n + 2 }
  return { _tag: "Y", m: n }
}
export const wuVal = (n: number): number => {
  const w = wuOf(n)
  return w._tag === "W" ? w.inner.m.length + w.v : w.m
}
export const wuInnerTag = (n: number): string => {
  const w = wuOf(n)
  return w._tag === "W" ? w.inner._tag : "none"
}
export const wuIsW = (n: number): boolean => wuOf(n)._tag === "W"

// TaggedStruct fields (the field site T-P2-52 kept refused). TB is also a
// member of the text-mapped union CU.
const TB = Schema.TaggedStruct("C", { m: Schema.String, k: Schema.Number })
const TD = Schema.TaggedStruct("D", { d: Schema.String })
const CU = Schema.Union([TB, TD])
export type CU = typeof CU.Type
export const cuOf = (n: number): CU => (n > 0 ? { _tag: "C", m: "cc", k: n } : { _tag: "D", d: "ddd" })
export const cuVal = (n: number): number => {
  const c = cuOf(n)
  return c._tag === "C" ? c.m.length + c.k : c.d.length
}
const TV = Schema.TaggedStruct("V", { inner: TB, v: Schema.Number })
// TE is no union's member: the field `extra` is the anonymous record of
// TE's fields AND its cooked `_tag`, as the checker path maps `TE.Type`.
const TE = Schema.TaggedStruct("E", { e: Schema.Number })
const TY = Schema.TaggedStruct("Z", { m: Schema.Number, extra: TE })
const VU = Schema.Union([TV, TY])
export type VU = typeof VU.Type
export const vuOf = (n: number): VU => {
  if (n === 0) return { _tag: "V", inner: { _tag: "C", m: "abcd", k: n + 5 }, v: n + 2 }
  return { _tag: "Z", m: n, extra: { _tag: "E", e: n * 3 } }
}
export const vuVal = (n: number): number => {
  const w = vuOf(n)
  return w._tag === "V" ? w.inner.m.length + w.inner.k + w.v : w.m
}
export const vuInnerTag = (n: number): string => {
  const w = vuOf(n)
  return w._tag === "V" ? w.inner._tag : "none"
}
export const vuExtra = (n: number): number => {
  const w = vuOf(n)
  return w._tag === "Z" ? (w.extra._tag === "E" ? w.extra.e : -1) : -2
}
export const vuInner = (s: string): VU => ({ _tag: "V", inner: { _tag: "C", m: s, k: 1 }, v: 0 })
export const vuMade = (s: string): number => {
  const w = vuInner(s)
  return w._tag === "V" ? w.inner.m.length : -1
}

// Outside the subset of the declaration text: a TaggedStruct FIELD whose tag
// is a constant. The checker resolves it, so the alias maps (T-P6-154).
const Tag = "N"
const TN = Schema.TaggedStruct(Tag, { n: Schema.Number })
const TQ = Schema.TaggedStruct("Q", { inner: TN })
const QU = Schema.Union([TQ, TD])
export type QU = typeof QU.Type
export const quOf = (n: number): QU => (n > 0 ? { _tag: "Q", inner: { _tag: "N", n } } : { _tag: "D", d: "dd" })
export const quVal = (n: number): number => {
  const v = quOf(n)
  return v._tag === "Q" ? v.inner.n + 100 : v.d.length
}
