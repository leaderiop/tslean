// T-CHK-11: anonymous object types are keyed by their full structural type.
export function sumNums(o: { readonly a: number[] }): number {
  return o.a.length
}
export function joinStrs(o: { readonly a: string[] }): number {
  return o.a.length
}
// The same key as sumNums, written twice (a mutable property modifier is not a model difference).
export function sumNumsAgain(o: { a: number[] }): number {
  return o.a.length
}
// type-level readonly of the field type
export function roNums(o: { readonly a: readonly number[] }): number {
  return o.a.length
}
// number vs bigint vs string
export function numField(o: { a: number }): number {
  return o.a
}
export function bigField(o: { a: bigint }): bigint {
  return o.a
}
export function strField(o: { a: string }): string {
  return o.a
}
// optional vs required
export function optField(o: { a?: number }): number {
  return o.a ?? 0
}
// nested anonymous records
export function nestNum(o: { a: { b: number } }): number {
  return o.a.b
}
export function nestStr(o: { a: { b: string } }): string {
  return o.a.b
}
// two unnamed discriminated unions with the same tags and different payloads
export function unionNums(u: { kind: "x"; v: number[] } | { kind: "y" }): number {
  return u.kind === "x" ? u.v.length : 0
}
export function unionStrs(u: { kind: "x"; v: string[] } | { kind: "y" }): number {
  return u.kind === "x" ? u.v.length : 0
}
// intersections merging the same names with different types
export function mergedNum(o: { a: number } & { b: number }): number {
  return o.a + o.b
}
export function mergedStr(o: { a: string } & { b: number }): number {
  return o.b
}
// audit: a named interface, and anonymous records with the same names
export interface Named {
  readonly p: number[]
}
export function namedSame(o: { readonly p: number[] }): number {
  return o.p.length
}
export function namedOther(o: { readonly p: string[] }): number {
  return o.p.length
}
// audit: a named tagged union, and an anonymous record carrying the tag of one variant
export type Shape = { readonly kind: "circle"; readonly r: number } | { readonly kind: "square"; readonly w: number }
export function shapeSame(s: { readonly kind: "circle"; readonly r: number }): number {
  return s.r
}
export function shapeOther(s: { readonly kind: "circle"; readonly r: string }): number {
  return s.r.length
}
export function useShape(s: Shape): number {
  return s.kind === "circle" ? s.r : s.w
}
// closer rows (T-CHK-11 round 2). The T-FLOW-11 repro: `{a: number[]}` and `{a: Len | undefined}`.
export interface Len { readonly length: number }
export function lenOpt(o: { readonly a: Len | undefined }): number {
  return o.a === undefined ? 0 : o.a.length
}
export function lenReq(o: { readonly a: Len }): number {
  return o.a.length
}
// field order inside one record does not matter; the same types in two orders are one declaration
export function orderAB(o: { a: number; b: string }): number {
  return o.a + o.b.length
}
export function orderBA(o: { b: string; a: number }): number {
  return o.a + o.b.length
}
// the same fields in two orders, with one type different, are two declarations
export function orderBAother(o: { b: number; a: number }): number {
  return o.a + o.b
}
// case-different field names share the base name `RecordBc` and are told apart only by the key
export function caseLower(o: { bc: number }): number {
  return o.bc
}
export function caseUpper(o: { Bc: number }): number {
  return o.Bc
}
