/**
 * R-Identity (spec 007 §5): `===` on record-typed operands.
 *
 * JS: two distinct literals are never identical, so `distinctLiterals()` is false, and an alias is
 * identical to its source. A naive translation lowers `===` to structural equality and answers
 * true for the first comparison.
 */

export interface Point {
  readonly n: number
}

export const sameRef = (a: Point, b: Point): boolean => a === b

export const distinctLiterals = (): boolean => {
  const a: Point = { n: 1 }
  const b: Point = { n: 1 }
  return a === b
}
