/** T-P6-242: records with a structure of their own (a recursive one, one that holds a union), whose fields have the name of
 * a type the emission writes, in the order they are declared. */
import type { Other } from "./other.ts"

export interface Tree { readonly Option: number; readonly List: number; readonly next?: Tree; readonly kids: readonly Tree[]; readonly text: string }
export const tree = (n: number): number => {
  const leaf: Tree = { Option: n, List: 1, kids: [], text: "ab" }
  const t: Tree = { Option: 2, List: 3, next: leaf, kids: [leaf, leaf], text: "" }
  return (t.next === undefined ? 0 : t.next.Option) + t.kids.length * 10 + leaf.text.length * 100 + t.List
}

/** `_root_` does not reach a type that is still being declared: the field named like the root namespace goes last. */
export interface Rooted { readonly TsLeanCorpus: number; readonly TsLean: number; readonly next?: Rooted; readonly name: string }
export const rooted = (n: number): number => {
  const leaf: Rooted = { TsLeanCorpus: n, TsLean: 1, name: "abc" }
  const r: Rooted = { TsLeanCorpus: 5, TsLean: 2, next: leaf, name: "" }
  return (r.next === undefined ? 0 : r.next.TsLeanCorpus * r.next.name.length) + r.TsLean
}

/** The root namespace, the type and the library types are all names of fields, and the fields are recursive. */
export interface Knot {
  readonly _root_: readonly number[]
  readonly TsLeanCorpus: readonly Knot[]
  readonly Record_Knot: readonly Knot[]
  readonly Option: readonly Knot[]
  readonly List: readonly Knot[]
  readonly TsLean?: Knot
  readonly n: number
}
export const knot = (n: number): number => {
  const leaf: Knot = { _root_: [], TsLeanCorpus: [], Record_Knot: [], Option: [], List: [], n }
  const k: Knot = { ...leaf, Record_Knot: [leaf], TsLean: leaf, n: 1 }
  return k.Record_Knot.length + k._root_.length + (k.TsLean === undefined ? 0 : k.TsLean.n)
}

/** The field `_root_` writes a type that is being declared, beside a field of the root namespace's name. */
export interface Late { readonly TsLeanCorpus: number; readonly List: number; readonly _root_: readonly Late[]; readonly other?: Other }
export const late = (n: number): number => {
  const leaf: Late = { TsLeanCorpus: n, List: 1, _root_: [] }
  const k: Late = { ...leaf, _root_: [leaf, leaf] }
  return k._root_.length * 10 + k.TsLeanCorpus
}
/** The own Lean names of the types of `_root_` are names of fields too: a union, an enum and a record that are declared
 * before this record, and the record itself (T-P6-254). */
export type Choice = { readonly kind: "p"; readonly n: number } | { readonly kind: "q"; readonly s: string }
export type Level = "low" | "high"
export interface OwnNames {
  readonly TsLeanCorpus: number
  readonly Union_Choice: number
  readonly Enum_EnumHighLow: number
  readonly Record_Tree: number
  readonly Record_OwnNames: number
  readonly _root_: readonly (readonly [Choice, Level, Tree, readonly OwnNames[]])[]
}
export const ownNames = (n: number): number => {
  const leaf: OwnNames = { TsLeanCorpus: n, Union_Choice: 2, Enum_EnumHighLow: 3, Record_Tree: 4, Record_OwnNames: 5, _root_: [] }
  const choice: Choice = { kind: "p", n: 1 }
  const level: Level = "low"
  const t: Tree = { Option: 1, List: 1, kids: [], text: "" }
  const o: OwnNames = { ...leaf, _root_: [[choice, level, t, [leaf, leaf]]] }
  return o._root_.length * 100 + o.TsLeanCorpus + o.Union_Choice + o.Enum_EnumHighLow + o.Record_Tree + o.Record_OwnNames
}
/** The same in a record that is not recursive. */
export interface OwnName { readonly TsLeanCorpus: number; readonly Union_Choice: number; readonly _root_: Choice }
export const ownName = (n: number): number => {
  const o: OwnName = { TsLeanCorpus: n, Union_Choice: 2, _root_: { kind: "p", n: 5 } }
  return o.TsLeanCorpus + o.Union_Choice + (o._root_.kind === "p" ? o._root_.n * 10 : 0)
}
/** The type of its `_root_` is another module's. */
export interface Abroad { readonly TsLeanCorpus: number; readonly tail?: Abroad; readonly _root_: Other }
export const abroad = (n: number): number => {
  const a: Abroad = { TsLeanCorpus: n, _root_: { at: 4 } }
  return a.TsLeanCorpus + a._root_.at
}

/** A group of two records and a union. */
export interface Even { readonly Option: number; readonly TsLeanCorpus: number; readonly odd?: Odd; readonly _root_?: Pick }
export interface Odd { readonly TsLean: number; readonly even?: Even; readonly label: string }
export type Pick = { readonly kind: "Option"; readonly even: Even } | { readonly kind: "List"; readonly odd: readonly Odd[] }
export const group = (n: number): number => {
  const e: Even = { Option: n, TsLeanCorpus: 2 }
  const o: Odd = { TsLean: 3, even: e, label: "abc" }
  const p: Pick = { kind: "List", odd: [o] }
  const top: Even = { Option: 1, TsLeanCorpus: 4, odd: o, _root_: p }
  return (top.odd === undefined ? 0 : top.odd.label.length) + (o.even === undefined ? 0 : o.even.Option) + (top._root_ === undefined ? 0 : 50)
}

/** Not recursive, but it holds a union, so it has no canonical shape. */
export interface Holds { readonly Bool: number; readonly Option: number; readonly TsLean: number; readonly on: boolean; readonly pick?: Pick }
export const holds = (n: number): number => {
  const h: Holds = { Bool: n, Option: 1, TsLean: 2, on: n > 2 }
  return h.on ? h.Bool + h.Option + h.TsLean : 0
}

/** The parameter, the result and the error type of a function are written after the fields. */
export interface WithFunction { readonly TsLean: number; readonly Unit: number; readonly run: (n: number) => string }
export const runs = (r: WithFunction, n: number): number => n + r.TsLean + r.Unit
