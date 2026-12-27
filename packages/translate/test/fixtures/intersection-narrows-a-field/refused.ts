/** T-P6-438: neither type of the field holds the other. */
type S = { readonly x: string; readonly y: number }
export const never = (v: S & { readonly x: number }): number => v.y
export const overlap = (v: { readonly k: "a" | "b" } & { readonly k: "b" | "c" }): string => v.k
/** The narrower type is that of an optional field: the field is there, and its type is the wider one without `undefined`. */
export const freer = (v: { readonly o?: 1 } & { readonly o: number | undefined }): number => v.o ?? 0
export const records = (v: { readonly r: { readonly a: number } } & { readonly r: { readonly b: number } }): number => v.r.a + v.r.b
