// T-P6-58: a computed `Math` member call over a literal-union key, run in Node and in the Lean model.

/** tempo's `DiffRoundingMethod` (`fixtures/generality/tempo@e80e7f2/src/diffRound.ts`). */
export type DiffRoundingMethod = "trunc" | "round" | "floor" | "ceil"

/** tempo's `diffRound` with its last line spelled `===` (the original `r == 0 ? 0 : r` is loose equality, TSL-E200). */
export function diffRound(value: number, method: DiffRoundingMethod = "trunc"): number {
  const r = Math[method](value)
  return r === 0 ? 0 : r
}

/** The bare call: `Math[method](value)`. */
export function rounded(value: number, method: DiffRoundingMethod): number {
  return Math[method](value)
}

/** A two-member key and a two-argument row (`Math.max` / `Math.min` over a list). */
export function extreme(a: number, b: number, which: "max" | "min"): number {
  return Math[which](a, b)
}

/** Members spelled in the reverse of their code-unit order: the arms follow code-unit order, whatever the union's. */
export function signOrAbs(v: number, k: "sign" | "abs"): number {
  return Math[k](v)
}

function isRounding(s: string): s is DiffRoundingMethod {
  return s.length > 0
}

/** A key a lying type predicate lets through: Node calls whatever `Math[s]` is; the model must fail. */
export function viaPredicate(value: number, s: string): number {
  return isRounding(s) ? Math[s](value) : -1
}
