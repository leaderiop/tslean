// A member of two unions is at the first of them in the source; one written like a member of another union stays at its own.
type S = { readonly k: "s"; readonly n: number }
type HeldS = { readonly s: S; readonly own: Own }
type First = S | { readonly k: "x" }
type Second = S | { readonly k: "y" }
export function shared(x: S): S { return x }
export function heldS(x: HeldS): S { return x.s }

type Own = { readonly k: "o"; readonly n: number }
type Other = { readonly k: "o"; readonly n: number } | { readonly k: "x" }
type Its = Own | { readonly k: "y" }
export function own(x: Own): Own { return x }
export function heldOwn(x: HeldS): Own { return x.own }
