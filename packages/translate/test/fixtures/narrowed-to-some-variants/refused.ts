/** T-P6-164: a union narrowed to some of its variants, or landing at another union, with no emission in the model: each
 * function is refused. */

type Tree = { readonly k: "leaf"; readonly n: number } | { readonly k: "node"; readonly l: Tree } | { readonly k: "nil" }

// A predicate that claims a variant with a field of another type.
type Loose = { readonly k: "a"; readonly n: number | string } | { readonly k: "b" } | { readonly k: "c" }
type Strict = { readonly k: "a"; readonly n: number } | { readonly k: "c" }
const strict = (u: Loose): u is Strict => u.k !== "b"
export function other(u: Loose): Strict | null { return strict(u) ? u : null }
export function otherField(h: { readonly u: Loose }): Strict | null { return strict(h.u) ? h.u : null }
export function otherElement(us: readonly Loose[]): Strict | null { return us[0] !== undefined && strict(us[0]) ? us[0] : null }
export function otherOption(u: Loose | undefined): Strict | null { return u !== undefined && strict(u) ? u : null }

// A union that holds itself: each of its values would be rebuilt at every depth.
type Chain = { readonly k: "node"; readonly l: Chain } | { readonly k: "nil" }
export function recursiveWhole(t: Chain): Tree { return t }

// A union that lacks a variant of the value's: only a cast says so.
type Narrow = { readonly k: "a"; readonly n: number } | { readonly k: "c"; readonly n: number }
type More = Narrow | { readonly k: "b" }
export function missingVariant(u: More): Narrow { return u as Narrow }

// A map: nothing checks its values for the key that only the wider variant has.
type Few = { readonly k: "a"; readonly n: number } | { readonly k: "b" }
type Many = { readonly k: "a"; readonly n: number; readonly m?: string } | { readonly k: "b" } | { readonly k: "c" }
export function insideMap(m: ReadonlyMap<string, Few>): ReadonlyMap<string, Many> { return m }
