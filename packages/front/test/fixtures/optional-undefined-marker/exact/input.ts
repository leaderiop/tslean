type MaybeNumber = number | undefined
interface In { readonly v: number }
type Generic<T> = { readonly g?: T }

export interface Fields {
  readonly required: number
  readonly requiredUndef: number | undefined
  readonly eNumber?: number
  readonly uNumber?: number | undefined
  readonly uAlias?: MaybeNumber
  readonly eRef?: In
  readonly uRef?: In | undefined
  readonly eList?: readonly number[]
  readonly uList?: readonly number[] | undefined
  readonly eLiteral?: "a" | "b"
  readonly uLiteral?: "a" | "b" | undefined
}
/* An inline object type, one per marker. */
export function exactInline(x: { readonly n?: number }): number { return x.n ?? 0 }
export function openInline(x: { readonly n?: number | undefined }): number { return x.n ?? 0 }
/* The same two shapes with a name: each inline type of the shape is at the one of its marker. */
export interface ExactNamed { readonly p?: string; readonly q: number }
export interface OpenNamed { readonly p?: string | undefined; readonly q: number }
export function atExactNamed(x: { readonly p?: string; readonly q: number }): number { return x.q }
export function atOpenNamed(x: { readonly p?: string | undefined; readonly q: number }): number { return x.q }
/* What the checker computes. */
export type Computed = Partial<{ readonly a: number; readonly b: number | undefined }>
export function computed(x: Computed): number { return x.a ?? x.b ?? 0 }
export function exactGeneric(x: Generic<number>): number { return x.g ?? 0 }
export function openGeneric(x: Generic<number | undefined>): number { return x.g ?? 0 }
export type BothSides = { readonly m?: number } & { readonly m?: number | undefined }
export function bothSides(x: BothSides): number { return x.m ?? 0 }
export type BothOpen = { readonly o?: number | undefined } & { readonly o?: number | undefined }
export function bothOpen(x: BothOpen): number { return x.o ?? 0 }
export type RequiredFirst = { readonly r: number; readonly t: number; readonly v?: number | undefined } & { readonly r?: number | undefined; readonly t?: number; readonly v?: number }
export function requiredFirst(x: RequiredFirst): number { return x.r }
export type RequiredLast = { readonly s?: number | undefined; readonly t?: number; readonly v?: number } & { readonly s: number; readonly t: number; readonly v?: number | undefined }
export function requiredLast(x: RequiredLast): number { return x.s }
/* A union's variants, and a member type that differs from one by the marker alone. */
export type Shape = { readonly k: "a"; readonly n?: number } | { readonly k: "b"; readonly n?: number | undefined }
export function area(s: Shape): number { return s.k === "a" ? s.n ?? 0 : 1 }
export function intoShape(x: { readonly k: "b"; readonly n?: number }): Shape { return x }
/* Two unions with a variant of one tag that differ by the marker: a type in place is at the one it equals, whichever is first. */
export type First = { readonly k: "p"; readonly n?: number | undefined } | { readonly k: "q" }
export type Second = { readonly k: "p"; readonly n?: number } | { readonly k: "r" }
export function atFirst(x: { readonly k: "p"; readonly n?: number | undefined }): string { return x.k }
export function atSecond(x: { readonly k: "p"; readonly n?: number }): string { return x.k }
/* The same with two instances of one generic union. */
type Opt<T> = { readonly k: "g"; readonly n?: T } | { readonly k: "h" }
export function openInstance(x: Opt<number | undefined>): string { return x.k }
export function exactInstance(x: Opt<number>): string { return x.k }
export function openMember(x: Extract<Opt<number | undefined>, { readonly k: "g" }>): string { return x.k }
export function exactMember(x: Extract<Opt<number>, { readonly k: "g" }>): string { return x.k }
/* `unknown` admits `undefined` by itself: no marker. */
export interface Holds { readonly raw?: unknown }
/* Flows between the two, one way and nested. */
export function widen(x: ExactNamed): OpenNamed { return x }
export function widenList(xs: readonly ExactNamed[]): readonly OpenNamed[] { return xs }
export function widenCall(x: ExactNamed): number { return atOpenNamed(x) }
/* Records without a tag, one of whose members lets the key hold `undefined`. */
export type Untagged = { readonly date: string; readonly zone?: string } | { readonly time: string; readonly zone?: string | undefined }
export function untagged(x: Untagged): Untagged { return x }
export type UntaggedOpenFirst = { readonly day: string; readonly zone?: string | undefined } | { readonly hour: string; readonly zone?: string }
export function untaggedOpenFirst(x: UntaggedOpenFirst): UntaggedOpenFirst { return x }
