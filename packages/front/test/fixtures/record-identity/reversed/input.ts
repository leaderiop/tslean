// T-CHK-11: anonymous object types are keyed by their full structural type.
export function useShape(s: Shape): number {
  return s.kind === "circle" ? s.r : s.w
}

export function shapeOther(s: { readonly kind: "circle"; readonly r: string }): number {
  return s.r.length
}
export function shapeSame(s: { readonly kind: "circle"; readonly r: number }): number {
  return s.r
}
export type Shape = { readonly kind: "circle"; readonly r: number } | { readonly kind: "square"; readonly w: number }
// audit: a named tagged union, and an anonymous record carrying the tag of one variant
export function namedOther(o: { readonly p: string[] }): number {
  return o.p.length
}
export function namedSame(o: { readonly p: number[] }): number {
  return o.p.length
}
export interface Named {
  readonly p: number[]
}
// audit: a named interface, and anonymous records with the same names
export function mergedStr(o: { a: string } & { b: number }): number {
  return o.b
}
export function mergedNum(o: { a: number } & { b: number }): number {
  return o.a + o.b
}
// intersections merging the same names with different types
export function unionStrs(u: { kind: "x"; v: string[] } | { kind: "y" }): number {
  return u.kind === "x" ? u.v.length : 0
}
export function unionNums(u: { kind: "x"; v: number[] } | { kind: "y" }): number {
  return u.kind === "x" ? u.v.length : 0
}
// two unnamed discriminated unions with the same tags and different payloads
export function nestStr(o: { a: { b: string } }): string {
  return o.a.b
}
export function nestNum(o: { a: { b: number } }): number {
  return o.a.b
}
// nested anonymous records
export function optField(o: { a?: number }): number {
  return o.a ?? 0
}
// optional vs required
export function strField(o: { a: string }): string {
  return o.a
}
export function bigField(o: { a: bigint }): bigint {
  return o.a
}
export function numField(o: { a: number }): number {
  return o.a
}
// number vs bigint vs string
export function roNums(o: { readonly a: readonly number[] }): number {
  return o.a.length
}
// type-level readonly of the field type
export function sumNumsAgain(o: { a: number[] }): number {
  return o.a.length
}
// The same key as sumNums, written twice (a mutable property modifier is not a model difference).
export function joinStrs(o: { readonly a: string[] }): number {
  return o.a.length
}
export function sumNums(o: { readonly a: number[] }): number {
  return o.a.length
}// closer rows, in the opposite source order
export function caseUpper(o: { Bc: number }): number {
  return o.Bc
}
export function caseLower(o: { bc: number }): number {
  return o.bc
}
export function orderBAother(o: { b: number; a: number }): number {
  return o.a + o.b
}
export function orderBA(o: { b: string; a: number }): number {
  return o.a + o.b.length
}
export function orderAB(o: { a: number; b: string }): number {
  return o.a + o.b.length
}
export interface Len { readonly length: number }
export function lenReq(o: { readonly a: Len }): number {
  return o.a.length
}
export function lenOpt(o: { readonly a: Len | undefined }): number {
  return o.a === undefined ? 0 : o.a.length
}
