// The object of `Point` is settled at `Named`, and that of `At` at the variant, by a second pass of the collection.
type Point = { readonly m: number }
interface Named { readonly m: number }
export function point(x: Point): Point { return x }
export function named(x: Named): number { return x.m }
type At = { readonly in: { readonly k: "a"; readonly n: number } }
type Either = { readonly k: "a"; readonly n: number } | { readonly k: "b" }
export function at(x: At): number { return x.in.n }
export function either(x: Either): string { return x.k }
