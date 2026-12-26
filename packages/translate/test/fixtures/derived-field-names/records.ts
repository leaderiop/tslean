/** T-P6-254: records whose fields have the name of a constant Lean declares with every structure (`rec`, `mk`, …), or
 * `_root_`, or one of these with a prime after it; each written, read, updated, converted and passed in and out. */

/** Every such name in one record of a canonical shape. */
export interface All {
  readonly rec: number
  readonly "rec'": number
  readonly "rec''": number
  readonly recOn: number
  readonly casesOn: number
  readonly noConfusion: number
  readonly noConfusionType: number
  readonly ctorIdx: number
  readonly ctorElim: number
  readonly mk: number
  readonly "mk'": number
  readonly below: number
  readonly brecOn: number
  readonly rec_1: number
  readonly below_1: number
  readonly brecOn_1: number
  readonly _sizeOf_1: number
  readonly _sizeOf_2_eq: number
  readonly _sizeOf_inst: number
  readonly _root_: number
  readonly "«rec»": number
  readonly plain: number
}
export const all = (n: number): All => ({
  rec: n, "rec'": 2, "rec''": 3, recOn: 4, casesOn: 5, noConfusion: 6, noConfusionType: 7, ctorIdx: 8, ctorElim: 9, mk: 10, "mk'": 11, below: 12, brecOn: 13,
  rec_1: 14, below_1: 15, brecOn_1: 16, _sizeOf_1: 17, _sizeOf_2_eq: 18, _sizeOf_inst: 19, _root_: 20, "«rec»": 21, plain: 22,
})
export const readRec = (r: All): number => r.rec
export const readPrimed = (r: All): number => r["rec'"]
export const readTwice = (r: All): number => r["rec''"]
export const readQuoted = (r: All): number => r["«rec»"]
const readAll = (r: All): string =>
  [r.rec, r["rec'"], r["rec''"], r.recOn, r.casesOn, r.noConfusion, r.noConfusionType, r.ctorIdx, r.ctorElim, r.mk, r["mk'"], r.below, r.brecOn,
    r.rec_1, r.below_1, r.brecOn_1, r._sizeOf_1, r._sizeOf_2_eq, r._sizeOf_inst, r._root_, r["«rec»"], r.plain].reduce((text, n) => `${text},${String(n)}`, "")
export const allRead = (n: number): string => readAll(all(n))
export const taken = ({ rec: first, mk, _root_: root }: All): number => first - mk + root
export const spread = (r: All, n: number): All => ({ ...r, rec: n, mk: r["mk'"], "rec'": r.rec })

/** Optional fields, and a mutable record. */
export interface Maybe { readonly mk?: string; readonly rec?: number | undefined; readonly casesOn: number; readonly _root_: string | number }
export const optional = (m: Maybe): string => (m.mk === undefined ? "none" : m.mk) + String(m.rec ?? -1) + String(m.casesOn)
export const kind = (m: Maybe): number => (typeof m._root_ === "string" ? m._root_.length : m._root_)
export const through = (m: Maybe | undefined): number | undefined => m?.rec
export const chained = (m: { readonly noConfusion?: { readonly below: number } }): number => m.noConfusion?.below ?? 7
export interface Counter { mk: number; "rec'": number; recOn: number }
export const counted = (n: number): Counter => {
  let c: Counter = { mk: n, "rec'": 2, recOn: 1 }
  c.mk = c.mk + 1
  c["rec'"] = c.mk * 2
  c.recOn += c["rec'"]
  return c
}

/** A record with a structure of its own, for which Lean declares more. */
export interface Tree { readonly rec: number; readonly below: readonly Tree[]; readonly brecOn?: Tree; readonly rec_1: string; readonly brecOn_1: number; readonly _sizeOf_2: number; readonly mk: number; readonly _root_: readonly Tree[] }
export const leaf = (n: number): Tree => ({ rec: n, below: [], rec_1: "ab", brecOn_1: 1, _sizeOf_2: 2, mk: 3, _root_: [] })
export const grown = (n: number): number => {
  const l = leaf(n)
  const t: Tree = { ...l, below: [l, l], brecOn: l, _root_: [l], mk: 4 }
  return t.below.length * 100 + t._root_.length * 10 + (t.brecOn === undefined ? 0 : t.brecOn.rec) + t.mk + t.rec_1.length
}
export const sumOf = (t: Tree): number => t.below.reduce((sum, b) => sum + b.rec, t.rec) + t._root_.length

/** The case T-P6-242 left: fields named like the root namespace, like the type itself, and `_root_` of the type itself. */
export interface Knot { readonly TsLeanCorpus: number; readonly Record_Knot: number; readonly List: number; readonly _root_: readonly Knot[] }
export const knot = (n: number): Knot => {
  const l: Knot = { TsLeanCorpus: n, Record_Knot: 1, List: 2, _root_: [] }
  return { ...l, Record_Knot: 3, _root_: [l, l] }
}
export const untied = (k: Knot): number => k._root_.length * 10 + k.Record_Knot + k.TsLeanCorpus

/** Variants of a union, one of them recursive; the tag field has such a name too. */
export type Shape = { readonly rec: "casesOn"; readonly mk: number; readonly recOn: string } | { readonly rec: "mk"; readonly casesOn: number; readonly below: readonly Shape[] }
export const shape = (n: number): Shape => {
  if (n > 2) return { rec: "casesOn", mk: n, recOn: "x" }
  const inner: Shape = { rec: "casesOn", mk: 1, recOn: "" }
  return { rec: "mk", casesOn: n, below: [inner] }
}
export const area = (s: Shape): number => (s.rec === "casesOn" ? s.mk + s.recOn.length : s.casesOn * 2 + s.below.length)
export const tagOf = (s: Shape): string => s.rec

/** Converted: to a record of optional fields, and a variant to the record that holds its tag. */
export interface Narrow { readonly mk: number; readonly rec?: number; readonly below?: number }
export const narrow = (n: number): Narrow => {
  const r = { mk: n, rec: n + 1 }
  return r
}
export type Box = { readonly mk: "a"; readonly rec: number } | { readonly mk: "b"; readonly rec: string }
export const boxed = (b: Box): { readonly mk: string; readonly rec: number } => (b.mk === "a" ? b : { mk: "c", rec: b.rec.length })

/** Read by a function that is given to an array method. */
export const picked = (rs: readonly Narrow[]): number => rs.map((r) => r.mk).reduce((a, b) => a + b, 0) + rs.filter((r) => r.rec !== undefined).length

/** Decoded from JSON. */
export const parsed = (n: number): number => {
  const p = JSON.parse(`{"mk":${n > 0 ? "5" : "6"},"rec":1}`) as { readonly mk: number; readonly rec: number }
  return p.mk * 10 + p.rec
}

/** Narrowed by a type predicate: alone, and as the elements an array method keeps. */
export interface Loose { readonly mk: string | number; readonly rec: number }
export interface Named { readonly mk: string; readonly rec: number }
const isNamed = (r: Loose): r is Named => typeof r.mk === "string"
export const named = (r: Loose): string => (isNamed(r) ? r.mk : "")
export const allNamed = (rs: readonly Loose[]): readonly Named[] => rs.filter(isNamed)
/** A generic record, sorted and read by its field; a tag and a field that are both `_root_`. */
export interface Generic<T> { readonly rec: T; readonly _root_: readonly T[] }
export const generic = (gs: readonly Generic<number>[]): readonly number[] => [...gs].sort((a, b) => a._root_.length - b._root_.length).map((g) => g._root_[0] ?? g._root_.length)
export type Tagged = { readonly kind: "_root_"; readonly _root_: number } | { readonly kind: "mk"; readonly rec: number }
export const tagged = (t: Tagged): number => (t.kind === "mk" ? t.rec : t._root_)
/** A constant. */
export const FIXED: { readonly rec: number; readonly noConfusion: readonly number[] } = { rec: 1, noConfusion: [1, 2] }
export const fixed = (n: number): number => FIXED.rec + FIXED.noConfusion.length + n

/** Several spreads in one value, one of an optional field. */
//@ exact a
//@ exact b
function mergedOf(a: { readonly rec: number }, b: { readonly rec?: number; readonly mk: number }): { readonly rec: number; readonly mk: number } {
  return { ...a, ...b }
}
export const merged = (n: number): number => {
  const m = mergedOf({ rec: n }, n > 0 ? { rec: 5, mk: 1 } : { mk: 2 })
  return m.rec * 10 + m.mk
}
/** Classes of data: a variant is read at the record of its class. */
export class Left { readonly tag = "l"; readonly rec: number; constructor(n: number) { this.rec = n } }
export class Right { readonly tag = "r"; readonly mk: number; constructor(n: number) { this.mk = n } }
export type Side = Left | Right
export const sideOf = (s: Side): number => (s.tag === "l" ? s.rec : s.mk * 2)
export const sideFrom = (n: number): number => sideOf(n > 0 ? new Left(n) : new Right(n))
/** A predicate claims a tag that is checked: in a field of a record, and of the variant of a union, read at another record. */
export interface Text { readonly rec: string; readonly mk: number }
export interface Case { readonly rec: "casesOn"; readonly mk: number }
const isCase = (t: Text): t is Case => t.rec === "casesOn"
const caseOf = (c: Case): number => c.mk
export const checked = (t: Text): number => (isCase(t) ? caseOf(t) : -1)
export interface Held { readonly tag: "a"; readonly rec: number; readonly mk: string }
export type Either = { readonly tag: "a"; readonly rec: number; readonly mk: string } | { readonly tag: "b"; readonly below: number }
const heldOf = (h: Held): string => String(h.rec) + h.mk
const isHeld = (e: Either): e is Held => e.tag === "a"
export const held = (e: Either): string => (isHeld(e) ? heldOf(e) : String(e.tag))
