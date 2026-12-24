/** T-P6-158: constants whose initialiser tests `_tag` on a value of a union discriminated by `kind`: the reference run of
 * the translator reads `_tag`. */

export type K = { readonly kind: "x"; readonly _tag: string } | { readonly kind: "y"; readonly _tag: string }

function whole(k: K): boolean {
  return k._tag === "q"
}
export const holds: boolean = whole({ kind: "x", _tag: "q" })
export const holdsNot: boolean = whole({ kind: "x", _tag: "r" })
export const discriminant: boolean = whole({ kind: "x", _tag: "x" }) && whole({ kind: "y", _tag: "x" })

function optional(k: K | undefined): boolean {
  return k?._tag === "q"
}
export const absent: boolean = optional(undefined)
export const held: boolean = optional({ kind: "y", _tag: "q" })
