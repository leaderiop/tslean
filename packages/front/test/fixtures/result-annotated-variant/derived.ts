// The first union takes its members from another. A field uses one before either is declared.
type HeldA = { readonly a: A }
type Some = Exclude<Every, { readonly k: "c" }>
type A = { readonly k: "a"; readonly n: number }
type Every = A | { readonly k: "b" } | { readonly k: "c" }
export function a(x: A): A { return x }
export function heldA(x: HeldA): A { return x.a }
