/** The field `R` of `S` has the name of the union declared before it. */
export type R = { readonly k: "x"; readonly n: number } | { readonly k: "y" }
export type S = { readonly R: { readonly k: "p" } | { readonly k: "q" } }
export const r = (x: R): number => (x.k === "y" ? 0 : x.n)
export const s = (x: S): string => x.R.k
