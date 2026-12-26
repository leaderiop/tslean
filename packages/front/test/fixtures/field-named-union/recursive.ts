/** `R` is in flight while the field of its name maps, and the union of the field holds an `R` in turn. */
export type R = { readonly k: "x"; readonly s: S } | { readonly k: "y" }
export type S = { readonly R: { readonly k: "p"; readonly back: R } | { readonly k: "q" } }
export const r = (x: R): boolean => x.k === "x" && x.s.R.k === "p"
export const s = (x: S): boolean => x.R.k === "p" && x.R.back.k === "y"
