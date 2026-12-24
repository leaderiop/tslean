// T-P6-135: unions of primitives and one record as parameters, results, fields, elements and map values, in a recursive
// family and with a discriminated union below the record: the DRT runs every function here
// (`packages/cli/test/drt-record-member-union.test.ts`), and `packages/translate/test/record-member-codec.test.ts` round-trips
// their values in the real Lean compiler.

export interface Options {
  readonly text: string
  readonly size?: number
}
export type TextOrOptions = string | Options

export function same(x: TextOrOptions): TextOrOptions {
  return x
}
export function textOf(x: TextOrOptions): string {
  return typeof x === "string" ? x : x.text
}
/** The test seeds a wrong model here: the TSIR of this function gets another literal than 7 in the record branch. */
export function sizeOf(x: TextOrOptions): number {
  if (typeof x === "object") return x.size ?? 7
  return x.length
}
export function chosen(b: boolean, text: string, size: number): TextOrOptions {
  return b ? text : { text, size }
}
export function fourKinds(x: string | number | boolean | Options): string {
  if (typeof x === "object") return x.text
  return typeof x === "string" ? "s" : typeof x === "number" ? "n" : "b"
}

// The union inside other types.
export interface Holder {
  readonly of: TextOrOptions
  readonly also?: TextOrOptions
}
export function held(h: Holder): TextOrOptions {
  return h.also ?? h.of
}
export function swapped(h: Holder): Holder {
  return h.also === undefined ? { of: "none", also: h.of } : { of: h.also, also: h.of }
}
export function records(xs: readonly TextOrOptions[]): number {
  return xs.filter((x) => typeof x === "object").length
}
export function maybe(x?: TextOrOptions): TextOrOptions {
  return x ?? { text: "absent" }
}
export function lookup(m: ReadonlyMap<string, TextOrOptions>, key: string): TextOrOptions | undefined {
  return m.get(key)
}

// A record that holds the union it is a member of: a recursive family, through a required field, and one of two records.
export interface Tree {
  readonly left: string | Tree
  readonly right?: number | Leaf
}
export interface Leaf {
  readonly up: readonly (number | Leaf)[]
}
export function sameTree(t: Tree): Tree {
  return t
}
export function leftOf(t: Tree): string | Tree {
  return t.left
}
export function leafSize(l: number | Leaf): number {
  return typeof l === "number" ? l : l.up.length
}

// A discriminated union below the record member.
export type Shape = { readonly kind: "dot"; readonly at: number } | { readonly kind: "line"; readonly from: number; readonly to: number }
export interface Drawn {
  readonly shape: Shape
}
export function shapeOf(x: number | Drawn): number | Drawn {
  return x
}
