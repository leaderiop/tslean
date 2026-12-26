// T-P6-212: the one tag scan. `_tag`, `kind` and `type` come first, in this order, then the other names.
export type First = { readonly a: "x"; readonly type: "t1"; readonly _tag: "p" } | { readonly a: "y"; readonly type: "t2"; readonly _tag: "q" }
export const atFirst = (value: First): number => 1
export type Second = { readonly a: "x"; readonly type: "t1"; readonly kind: "p" } | { readonly a: "y"; readonly type: "t2"; readonly kind: "q" }
export const atSecond = (value: Second): number => 1
export type Third = { readonly z: "x"; readonly b: "p" } | { readonly z: "y"; readonly b: "q" }
export const atThird = (value: Third): number => 1

// A literal the checker cannot give exactly is no tag: named as the tag under a conventional name, and as a field under another.
type Inexact = `x${"\uD800"}`
export type InexactTag = { readonly _tag: Inexact; readonly n: number } | { readonly _tag: "b" }
export const atInexactTag = (value: InexactTag): number => 1
export type InexactCode = { readonly code: Inexact; readonly n: number } | { readonly code: "b" }
export const atInexactCode = (value: InexactCode): number => 1

// A field whose NAME the checker cannot give exactly refuses the union: it is never left out of the variant.
export type InexactName = { readonly [K in "_tag" | Inexact]: K extends "_tag" ? "m" : number } | { readonly _tag: "b" }
export const atInexactName = (value: InexactName): number => 1
