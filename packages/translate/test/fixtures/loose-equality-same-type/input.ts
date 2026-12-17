// T-P6-68: loose equality between two operands of one primitive type, run in Node and in the Lean model.

/** tempo's `DiffRoundingMethod` (`fixtures/generality/tempo@e80e7f2/src/diffRound.ts`). */
export type DiffRoundingMethod = "trunc" | "round" | "floor" | "ceil"

/** tempo's `diffRound`, both lines as tempo writes them (`r == 0` with `r: number`). */
export function diffRound(value: number, method: DiffRoundingMethod = "trunc"): number {
  const r = Math[method](value)
  return r == 0 ? 0 : r
}

/** Two numbers. */
export function numEq(a: number, b: number): boolean {
  return a == b
}

/** Two numbers, negated. */
export function numNe(a: number, b: number): boolean {
  return a != b
}

/** A number against a number literal. */
export function isZero(a: number): boolean {
  return a == 0
}

/** A number literal against a number (literal on the left), negated. */
export function notZero(a: number): boolean {
  return 0 != a
}

/** Two strings. */
export function strEq(a: string, b: string): boolean {
  return a == b
}

/** Two strings, negated. */
export function strNe(a: string, b: string): boolean {
  return a != b
}

/** A string against a string literal. */
export function isEmpty(s: string): boolean {
  return s == ""
}

/** Two booleans. */
export function boolEq(a: boolean, b: boolean): boolean {
  return a == b
}

/** Two booleans, negated. */
export function boolNe(a: boolean, b: boolean): boolean {
  return a != b
}

/** A boolean against a boolean literal. */
export function boolTrue(a: boolean): boolean {
  return a == true
}

/** A boolean literal against a boolean (literal on the left), negated. */
export function falseNe(a: boolean): boolean {
  return false != a
}

/** tempo's `DiffRoundingMethod`-like literal union against a string: the mapper's `enum` declaration, string-valued. */
export function literalUnion(k: DiffRoundingMethod, s: string): boolean {
  return k == s
}

export enum Str { A = "a", B = "b" }

/** A string enum against a string, negated: the members are strings (the mapper refuses every other enum, TSL-E114). */
export function enumStr(e: Str, s: string): boolean {
  return e != s
}

/** An alias of `number` against a number. */
export type Ms = number
export function aliasNum(a: Ms, b: number): boolean {
  return a == b
}

/** A literal union of numbers (mapped as `number`) against a number. */
export function numberLiterals(k: 1 | 2, n: number): boolean {
  return k == n
}
