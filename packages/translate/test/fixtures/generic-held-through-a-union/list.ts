interface Cell<T> { readonly head: T; readonly tail: List<T> }
type List<T> = { readonly k: "cons"; readonly cell: Cell<T> } | { readonly k: "nil" }
export const f = (x: List<number>): number => 1
