/** The field nested, optional, beside a nil, in parentheses and computed by the checker; and members an alias does declare. */
export type R = { readonly k: "x"; readonly n: number } | { readonly k: "y" }
export type Nested = { readonly in: { readonly R: { readonly k: "p" } | { readonly k: "q" } } }
export type Optional = { readonly R?: { readonly k: "p" } | { readonly k: "q" } }
export type Nil = { readonly R: ({ readonly k: "p" } | { readonly k: "q" }) | null }
export type Computed = { readonly R: Exclude<{ readonly k: "p" } | { readonly k: "q" } | "z", "z"> }
export type Flagged = { readonly R: { readonly k: true } | { readonly k: false } }
export type Declared = { readonly S: R; readonly o?: R; readonly list: readonly R[] }
export const nested = (x: Nested): string => x.in.R.k
export const optional = (x: Optional): boolean => x.R === undefined
export const inPlace = (x: { readonly R?: { readonly k: "p" } | { readonly k: "q" } }): boolean => optional(x)
export const nil = (x: Nil): boolean => x.R === null
export const computed = (x: Computed): string => x.R.k
export const flagged = (x: Flagged): boolean => x.R.k
export const declared = (x: Declared): boolean => x.S.k === "x" && x.o === undefined
export const r = (x: R): number => (x.k === "y" ? 0 : x.n)
