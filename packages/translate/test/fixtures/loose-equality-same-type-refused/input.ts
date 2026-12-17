// T-P6-68: loose equalities whose operands are not one primitive type stay TSL-E200 (ECMA-262 §7.2.14 steps 2-14 coerce).

/** A union against a number. */
export function unionNum(a: number | string, b: number): boolean {
  return a == b
}

/** A union against a string, negated. */
export function unionStr(a: number | string, b: string): boolean {
  return a != b
}

/** An option against a number literal. */
export function optionNum(a: number | undefined): boolean {
  return a == 0
}

/** `x == null` (null or undefined, T-P0-37): out of scope. */
export function eqNull(a: number | null): boolean {
  return a == null
}

/** `x == undefined`. */
export function eqUndefined(a: string | undefined): boolean {
  return a == undefined
}

/** `unknown` against a number. */
export function unknownNum(a: unknown): boolean {
  return a == 1
}

/** Two objects. */
export function objects(a: { readonly v: number }, b: { readonly v: number }): boolean {
  return a == b
}

/** A bigint against a bigint-or-number union. */
export function bigintMix(a: bigint, b: bigint | number): boolean {
  return a == b
}

/** Two bigints. */
export function bigints(a: bigint, b: bigint): boolean {
  return a == b
}

/** A literal union of a string and a number against a string. */
export function mixedLiterals(k: "a" | 1, s: string): boolean {
  return k == s
}

/** Two primitives of different types, the checker's error suppressed (a recorded `tsIgnore` assumption): `1 == "1"`. */
export function differentPrimitives(a: number, b: string): boolean {
  // @ts-ignore TS2367: the comparison is the point of this case
  return a == b
}

/** An operand whose type the mapper refuses (`any`) against a number literal. */
export function anyNum(a: number): boolean {
  return (a as any) == 1
}

/** A bigint against a bigint literal. */
export function bigintLiteral(a: bigint): boolean {
  return a == 1n
}

/** A string against a boolean literal, the checker's error suppressed: `"1" == true` is `true` in JS (ToNumber on both). */
export function strTrue(s: string): boolean {
  // @ts-ignore TS2367: the comparison is the point of this case
  return s == true
}

/** A number against a boolean literal, the checker's error suppressed: `1 == true` is `true` in JS. */
export function numTrue(n: number): boolean {
  // @ts-ignore TS2367: the comparison is the point of this case
  return n == true
}

/** A boolean against a string literal, negated, the checker's error suppressed: `false != ""` is `false` in JS. */
export function boolNeStr(a: boolean): boolean {
  // @ts-ignore TS2367: the comparison is the point of this case
  return a != ""
}

/** A string against a number literal, the checker's error suppressed: `"1" == 1` is `true` in JS. */
export function strOne(s: string): boolean {
  // @ts-ignore TS2367: the comparison is the point of this case
  return s == 1
}
