/** T-P6-242: records with a canonical shape, whose fields have the name of a type the emission writes. The fields of a
 * shape are sorted by name, so the capturing field stands before the field that writes the type. */

export interface AnOption { readonly Option: number; readonly z?: string }
export const anOption = (n: number): number => {
  const r: AnOption = n > 2 ? { Option: n, z: "abc" } : { Option: n }
  return r.z === undefined ? r.Option : r.Option + r.z.length
}

export interface AList { readonly List: number; readonly z: readonly number[] }
export const aList = (n: number): number => {
  const r: AList = { List: n, z: [n, n + 1] }
  const s: AList = { ...r, List: 10 }
  return s.List + s.z.length + r.List
}

export interface ABool { readonly Bool: number; readonly z: boolean }
export const aBool = (n: number): boolean => {
  const r: ABool = { Bool: n, z: n > 2 }
  return r.z && r.Bool > 0
}

export interface AnInt { readonly Int: number; readonly z: bigint }
export const anInt = (r: AnInt): number => r.Int + 1

export interface AUnit { readonly Unit: number; readonly z: undefined }
export const aUnit = (n: number): number => {
  const r: AUnit = { Unit: n, z: undefined }
  return r.Unit + 1
}

export interface ATsLean { readonly TsLean: number; readonly mode: "on" | "off"; readonly y: string; readonly z: string | null | undefined }
export const aTsLean = (n: number): number => {
  const r: ATsLean = { TsLean: n, mode: "on", y: "abcd", z: n > 2 ? null : undefined }
  return r.z === null && r.mode === "on" ? r.TsLean + r.y.length : r.TsLean
}

export interface Inner { readonly at: number }
/** The field after `TsLeanCorpus` holds a shape, which has a name under that namespace. */
export interface ARoot { readonly TsLeanCorpus: number; readonly z: Inner }
export const aRoot = (n: number): number => {
  const r: ARoot = { TsLeanCorpus: n, z: { at: n + 1 } }
  return r.TsLeanCorpus * r.z.at
}

/** `_root_` is the head of the names that are written around the others. */
export interface AllOfThem {
  readonly BEq: boolean
  readonly Bool: boolean
  readonly Int: bigint
  readonly List: readonly bigint[]
  readonly Option: string | undefined
  readonly Prod: readonly [number, string]
  readonly Repr: number
  readonly TsLean: number
  readonly TsLeanCorpus: Inner
  readonly Unit: undefined
  readonly _root_: readonly Inner[]
  readonly z: readonly [boolean, readonly string[]]
  readonly zz?: Inner
}
export const allOfThem = (r: AllOfThem): number => {
  const s: AllOfThem = { ...r, _root_: [{ at: 1 }, { at: 2 }], zz: { at: 9 } }
  return (r.Bool ? 1 : 2) + r.List.length + (r.Option === undefined ? 0 : r.Option.length) + r.Prod[0] + r.Repr + r.TsLean + r.TsLeanCorpus.at
    + r._root_.length * 100 + s._root_.length + r.z[1].length + (s.zz === undefined ? 0 : s.zz.at)
}

export interface Holder { readonly Option: number; readonly List: number; readonly TsLean: number; readonly m: ReadonlyMap<string, number>; readonly s: ReadonlySet<string>; readonly u: unknown }
export const holder = (r: Holder): number => (r.m.size + r.s.size) * 10 + r.Option + r.List + r.TsLean

/** Fields of these names capture nothing: no type is written with them. */
export interface NotCaptured { readonly Empty: number; readonly JsNum: number; readonly Nat: number; readonly String: number; readonly z?: string }
export const notCaptured = (n: number): number => {
  const r: NotCaptured = { Empty: n, JsNum: 1, Nat: 2, String: 3, z: "a" }
  return r.Empty + r.JsNum + r.Nat + r.String + (r.z === undefined ? 0 : r.z.length)
}

/** Names that are no identifier, one of them the text of a reference to a shape. */
export interface Quoted { readonly "TsLeanCorpus.Shapes.Shape_none": number; readonly "Option.x": number; readonly z?: Inner }
export const quoted = (n: number): number => {
  const r: Quoted = { "TsLeanCorpus.Shapes.Shape_none": n, "Option.x": 2, z: { at: 3 } }
  return r["TsLeanCorpus.Shapes.Shape_none"] + r["Option.x"] + (r.z === undefined ? 0 : r.z.at)
}
