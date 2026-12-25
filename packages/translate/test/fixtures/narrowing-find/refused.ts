/** T-P6-161: a claim the model has no narrowing to (T-P6-42), and elements whose `null` the found `undefined` would hide. */
type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
interface Extra { readonly extra: number }

export function intersection(xs: readonly S[]): string { const f = xs.find((x): x is Extract<S, { readonly _tag: "A" }> & Extra => x._tag === "A"); return f === undefined ? "none" : f._tag }
export function intersectionOf(o: { readonly xs: readonly S[] } | undefined): string | undefined { return o?.xs.find((x): x is Extract<S, { readonly _tag: "A" }> & Extra => x._tag === "A")?._tag }
export function nulls(xs: readonly (S | null)[]): string { const f = xs.find((x): x is Extract<S, { readonly _tag: "A" }> => x !== null); return f === undefined ? "none" : f._tag }
export function boths(xs: readonly (S | null | undefined)[]): string { const f = xs.find((x): x is Extract<S, { readonly _tag: "A" }> => x !== null && x !== undefined); return f === undefined ? "none" : f._tag }
