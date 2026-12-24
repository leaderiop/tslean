/** T-P6-140: an option of a tagged union narrowed by a predicate to an intersection has no Lean value whole, and
 * `||` of a value at the variant and one at the union has no single carrier; a second
 * literal property the union is not discriminated by is not its tag. */

import type { U } from "./input.ts"

interface Extra {
  readonly more: string
}
function isMore(u: U | undefined): u is (Extract<U, { readonly _tag: "A" }> & Extra) | undefined {
  return u === undefined || u._tag === "A"
}
export function kept(u: U | undefined): U | undefined {
  return isMore(u) ? u : undefined
}
export function more(u: U | undefined): string | undefined {
  return isMore(u) ? u?.more : undefined
}
export function orFalsy(u: U | undefined, d: U): U { if (u?._tag === "B") return d; return u || d }
export type Two = { readonly _tag: "A"; readonly kind: "k"; readonly a: number } | { readonly _tag: "B"; readonly kind: "l" }
export function second(u: Two | undefined): string | undefined { return u?.kind }
