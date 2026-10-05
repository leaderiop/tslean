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
