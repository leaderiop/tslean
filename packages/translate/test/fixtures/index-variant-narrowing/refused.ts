/** T-P6-113: a value of a tagged union narrowed by a predicate to an intersection has no Lean value whole, and no field the
 * union's own member does not hold. */

import type { S } from "./input.ts"

interface Extra {
  readonly more: string
}
function isMore(u: S | undefined): u is Extract<S, { readonly _tag: "A" }> & Extra {
  return u !== undefined && u._tag === "A"
}
export function memberMore(t: readonly [number, S]): string {
  return isMore(t[1]) ? t[1].more : "b"
}
export function elemMore(xs: readonly S[]): string {
  return isMore(xs[0]) ? xs[0].more : "b"
}
export function memberWhole(t: readonly [number, S]): S {
  return isMore(t[1]) ? t[1] : { _tag: "B", b: 1 }
}
export function elemWhole(xs: readonly S[]): S {
  return isMore(xs[0]) ? xs[0] : { _tag: "B", b: 1 }
}
export function elemKept(xs: readonly S[]): string {
  if (!isMore(xs[0])) return "b"
  const s = xs[0]
  return s.a
}
