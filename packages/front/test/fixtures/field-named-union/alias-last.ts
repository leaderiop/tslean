/** The two aliases of `alias-first.ts` in the other order. */
export type S = { readonly R: { readonly k: "p" } | { readonly k: "q" } }
export type R = { readonly k: "x"; readonly n: number } | { readonly k: "y" }
export const r = (x: R): number => (x.k === "y" ? 0 : x.n)
export const s = (x: S): string => x.R.k
