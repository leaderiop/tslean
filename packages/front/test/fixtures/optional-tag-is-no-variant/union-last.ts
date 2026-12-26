/** T-P6-337: the records are written before the union, and collected before it is known. */
export const optional = (x: { readonly kind?: "L"; readonly n: number }): string => x.kind ?? "none"
export const required = (x: { readonly kind: "L"; readonly n: number }): string => x.kind
interface Holder { readonly one: { readonly kind?: "L"; readonly n: number }; readonly two: { readonly kind: "L"; readonly n: number } }
export const held = (h: Holder): string => h.one.kind ?? h.two.kind
type Late = { readonly kind: "L"; readonly n: number } | { readonly kind: "M"; readonly n: number }
export const kindOf = (l: Late): string => l.kind
