/** T-P6-158: `_tag` tests that are refused, as the field read `k._tag` is: the Lean union has no field of its own but the
 * discriminant. */

export type K = { readonly kind: "x"; readonly _tag: string } | { readonly kind: "y"; readonly _tag: string }

interface Extra {
  readonly more: string
}

function isMore(k: K): k is Extract<K, { readonly kind: "x" }> & Extra {
  return k.kind === "x"
}

export function whole(k: K): boolean {
  return k._tag === "q"
}
export function wholeNot(k: K): boolean {
  return k._tag !== "q"
}
export function option(k: K | undefined): boolean {
  return k?._tag === "q"
}
export function optionBoth(k: K | null | undefined): boolean {
  return k?._tag === "q"
}
export function present(k: K | undefined): boolean {
  return k !== undefined && k._tag === "q"
}
export function read(k: K): string {
  return k._tag
}
// Narrowed to an intersection with a record the union does not hold.
export function merged(k: K): boolean {
  return isMore(k) && k._tag === "q"
}
