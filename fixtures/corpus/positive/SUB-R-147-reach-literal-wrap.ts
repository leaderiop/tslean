// A numeric literal assigned to a field the reachFields pre-pass has
// already overridden to `Option Nat` (SUB-R-141, triggered here by the
// `=== Number.POSITIVE_INFINITY` comparison) wraps as `some v` — qadi's own
// FieldPath.ts `shapeOf` idiom.
export interface Bound {
  readonly level: number
}

export const isUnbounded = (b: Bound): boolean => b.level === Number.POSITIVE_INFINITY

export const bounded = (): Bound => ({ level: 1 })
