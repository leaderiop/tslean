/** T-P6-438: neither type of the field holds the other. */
type S = { readonly x: string; readonly y: number }
export const never = (v: S & { readonly x: number }): number => v.y
export const overlap = (v: { readonly k: "a" | "b" } & { readonly k: "b" | "c" }): string => v.k
export const records = (v: { readonly r: { readonly a: number } } & { readonly r: { readonly b: number } }): number => v.r.a + v.r.b
