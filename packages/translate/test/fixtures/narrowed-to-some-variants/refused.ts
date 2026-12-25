/** T-P6-164: a union narrowed to some of its variants, or landing at another union, with no emission in the model: each
 * function is refused. */

// A variant that holds the union: its record has no canonical shape, so the two of `Tree` and of the narrowed union differ.
type Tree = { readonly k: "leaf"; readonly n: number } | { readonly k: "node"; readonly l: Tree } | { readonly k: "nil" }
type NotLeaf = Extract<Tree, { k: "node" | "nil" }>
export function recursive(t: Tree): NotLeaf | null { return t.k !== "leaf" ? t : null }
export function recursiveField(h: { readonly t: Tree }): NotLeaf | null { return h.t.k !== "leaf" ? h.t : null }
export function recursiveElement(ts: readonly Tree[]): NotLeaf | null { return ts[0] !== undefined && ts[0].k !== "leaf" ? ts[0] : null }
export function recursiveOption(t: Tree | undefined): NotLeaf | null { return t !== undefined && t.k !== "leaf" ? t : null }
export function recursiveWhole(t: NotLeaf): Tree { return t }

// The target holds the variant with a wider field.
type Narrow = { readonly k: "a"; readonly n: number } | { readonly k: "c"; readonly n: number }
type Wide = { readonly k: "a"; readonly n: number | string } | { readonly k: "b" } | { readonly k: "c"; readonly n: number }
export function widerField(u: Narrow): Wide { return u }

// A union that lacks a variant of the value's: only a cast says so.
type More = Narrow | { readonly k: "b" }
export function missingVariant(u: More): Narrow { return u as Narrow }
