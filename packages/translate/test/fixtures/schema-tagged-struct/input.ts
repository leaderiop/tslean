// T-P2-52: a Schema.Union of Schema.TaggedStruct consts maps from its
// declaration TEXT: the tag is the first argument, read as ONE whole quoted
// literal and cooked (`"\uD800"` is one code unit, `"a\"b"` three).
import * as Schema from "effect/Schema"

const TA = Schema.TaggedStruct("\uD800", { n: Schema.Number })
const TB = Schema.TaggedStruct("B", { m: Schema.String })
const TC = Schema.TaggedStruct('\uFEFFc', { k: Schema.Number })
const TD = Schema.TaggedStruct("a\"b,c", { d: Schema.Boolean })
const TU = Schema.Union([TA, TB, TC, TD])
export type TU = typeof TU.Type

export const tuOf = (n: number): TU =>
  n === 0 ? { _tag: "\uD800", n: 1 } : n === 1 ? { _tag: "B", m: "bee" } : n === 2 ? { _tag: "\uFEFFc", k: 3 } : { _tag: "a\"b,c", d: n > 2 }
export const tuTag = (n: number): string => tuOf(n)._tag
export const tuEq = (n: number, s: string): boolean => tuOf(n)._tag === s
// (the BOM test below is spelled RAW, U+FEFF in the source; TC spells it escaped)
export const tuVal = (n: number): number => {
  const t = tuOf(n)
  if (t._tag === "\uD800") return t.n
  if (t._tag === "B") return t.m.length
  if (t._tag === "﻿c") return t.k
  return t.d ? 40 : 41
}
export const tuMake = (s: string): TU => ({ _tag: "B", m: s })
export const tuMade = (s: string): number => (tuMake(s)._tag === "B" ? tuVal(1) : tuVal(0))

// Outside the subset of the declaration text. The checker resolves the type of
// NU, SU and CU; the others stay refused at the alias, located (never silent).
const Tag = "X"
const NA = Schema.TaggedStruct(Tag, { n: Schema.Number })
const NB = Schema.TaggedStruct("Y", { m: Schema.Number })
const NU = Schema.Union([NA, NB])
export type NU = typeof NU.Type

const extra = { q: Schema.Number }
const SA = Schema.TaggedStruct("S", { ...extra })
const SU = Schema.Union([SA, NB])
export type SU = typeof SU.Type

const CA = Schema.TaggedStruct("C", { ["c"]: Schema.Number })
const CU = Schema.Union([CA, NB])
export type CU = typeof CU.Type

const OA = Schema.Array(Schema.Number)
const OU = Schema.Union([OA, NB])
export type OU = typeof OU.Type

const MA = Schema.TaggedStruct("M" + "1", { n: Schema.Number })
const MU = Schema.Union([MA, NB])
export type MU = typeof MU.Type

// A TaggedStruct whose fields carry their own `_tag`: its type is `never`, refused.
const XA = Schema.TaggedStruct("X", { _tag: Schema.Literal("Z"), n: Schema.Number })
const XU = Schema.Union([XA, NB])
export type XU = typeof XU.Type

// A TaggedStruct reused as a FIELD of another union's member (TB is also a
// member of the text-mapped TU). Since T-P2-62 the field maps by text to the
// record the checker path gives its type (TU's variant `TUB`), so `WU` maps
// and the narrowing reader `wuVal` refs `WU` itself.
const TW = Schema.TaggedStruct("W", { inner: TB, v: Schema.Number })
const WU = Schema.Union([TW, NB])
export type WU = typeof WU.Type
export const wuOf = (n: number): WU => {
  if (n === 0) return { _tag: "W", inner: { _tag: "B", m: "hey" }, v: n + 2 }
  return { _tag: "Y", m: n }
}
export const wuVal = (n: number): number => {
  const w = wuOf(n)
  return w._tag === "W" ? w.inner.m.length + w.v : w.m
}

// T-P6-154: the three aliases above whose type the checker resolves map by its
// members: a tag that is a constant, a spread and a computed key. Each is built
// and read here.
export const nuOf = (n: number): NU => (n > 0 ? { _tag: "X", n } : { _tag: "Y", m: 9 })
export const nuVal = (n: number): number => {
  const v = nuOf(n)
  return v._tag === "X" ? v.n + 100 : v.m
}
export const suOf = (n: number): SU => (n > 0 ? { _tag: "S", q: n } : { _tag: "Y", m: 9 })
export const suVal = (n: number): number => {
  const v = suOf(n)
  return v._tag === "S" ? v.q + 100 : v.m
}
export const cuOf = (n: number): CU => (n > 0 ? { _tag: "C", c: n } : { _tag: "Y", m: 9 })
export const cuVal = (n: number): number => {
  const v = cuOf(n)
  return v._tag === "C" ? v.c + 100 : v.m
}
