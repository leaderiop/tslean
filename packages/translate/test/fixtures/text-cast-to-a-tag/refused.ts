/** T-P6-243: a union of literals as the tag of a union has no emission, so no literal answers for it. */
type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
export function castUnion(t: string): string { const u: U = { _tag: t as "A" | "B", v: 1 }; return u._tag }
export function paramUnion(k: "A" | "B"): string { const u: U = { _tag: k, v: 1 }; return u._tag }
