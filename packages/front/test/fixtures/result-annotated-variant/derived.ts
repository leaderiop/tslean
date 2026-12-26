// The first union takes its members from another, and is declared before it.
type Some = Exclude<Every, { readonly k: "c" }>
type HeldA = { readonly a: A }
type A = { readonly k: "a"; readonly n: number }
type Every = A | { readonly k: "b" } | { readonly k: "c" }
export function a(x: A): A { return x }
export function heldA(x: HeldA): A { return x.a }
