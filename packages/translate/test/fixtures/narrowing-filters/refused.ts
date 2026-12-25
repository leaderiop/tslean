/** T-P6-134: a callback that narrows the element to a type the model has no narrowing to: each function is refused. */

export type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string }
type A = Extract<Shape, { k: "a" }>

export function intersection(us: readonly Shape[]): number { return us.filter((u): u is A & { readonly extra: number } => u.k === "a").length }
export function literalField(us: readonly { readonly k: "a" | "b"; readonly n: number }[]): number { return us.filter((u): u is { readonly k: "a"; readonly n: number } => u.k === "a").length }
export function member(us: readonly (readonly [string, string | number])[]): (readonly [string, string])[] { return us.filter((u): u is readonly [string, string] => typeof u[1] === "string") }
export function memberFound(us: readonly (readonly [string, string | number])[]): (readonly [string, string]) | undefined { return us.find((u): u is readonly [string, string] => typeof u[1] === "string") }
// A union of two of the variants, told apart by another field: no value of it holds the variants' records.
type Pair = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly n: number } | { readonly k: "c"; readonly s: string }
export function otherField(us: readonly Pair[]): number { return us.filter((u): u is { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly n: number; readonly extra?: string } => u.k !== "c").length }
// The narrowed member's record is another one, although a different variant holds its fields.
type Wide = { readonly k: "a"; readonly n: number | string } | { readonly k: "b"; readonly n: number } | { readonly k: "c"; readonly s: string }
export function otherRecord(us: readonly Wide[]): number { return us.filter((u): u is { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly n: number } => u.k !== "c").length }
// A variant that holds the union: its record has no canonical shape, so the two of `Tree` and of the narrowed union differ.
type Tree = { readonly k: "leaf"; readonly n: number } | { readonly k: "node"; readonly l: Tree } | { readonly k: "nil" }
type NotLeaf = Extract<Tree, { k: "node" | "nil" }>
export function recursive(us: readonly Tree[]): NotLeaf[] { return us.filter((u): u is NotLeaf => u.k !== "leaf") }
