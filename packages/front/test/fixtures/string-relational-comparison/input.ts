// T-P6-20: relational comparison on two strings (UTF-16 code-unit order) and on `string | number` operands (ECMA-262
// IsLessThan: two strings by code units, otherwise StringToNumber and the number order, NaN false).

// The generality probe (`compareStringsP`) and the one-line comparator.
export function compareStrings(a: string, b: string): number {
  if (a > b) return 1
  if (a < b) return -1
  return 0
}

export const lessThan = (a: string, b: string) => (a < b ? 1 : 0)

export function lt(a: string, b: string): boolean {
  return a < b
}

export function le(a: string, b: string): boolean {
  return a <= b
}

export function gt(a: string, b: string): boolean {
  return a > b
}

export function ge(a: string, b: string): boolean {
  return a >= b
}

// A string literal operand and a string enum (a union of string literals).
export type Level = "low" | "mid" | "high"

export function beforeM(s: string): boolean {
  return s < "m"
}

export function levelBelow(a: Level, b: Level): boolean {
  return a < b
}

// The compare-versions `compareStrings` shape (`src/utils.ts`): `ap`, `bp` are `string | number` (the result of
// `forceType`, the same kind at run time but not in the static type).
export function compareSegments(ap: string | number, bp: string | number): number {
  if (ap > bp) return 1
  if (ap < bp) return -1
  return 0
}

export function mixedLt(a: string | number, b: string | number): boolean {
  return a < b
}

export function mixedLe(a: string | number, b: string | number): boolean {
  return a <= b
}

export function mixedGt(a: string | number, b: string | number): boolean {
  return a > b
}

export function mixedGe(a: string | number, b: string | number): boolean {
  return a >= b
}

// One union operand and one string operand (the checker rejects `string | number < number`, TS2365).
export function stringAboveUnion(s: string, b: string | number): boolean {
  return s > b
}

// A comparison inside a larger expression (a short-circuit operand and a conditional test).
export function between(lo: string, x: string, hi: string): boolean {
  return lo <= x && x < hi
}

export function maxString(a: string, b: string): string {
  return a >= b ? a : b
}

// Still refused (TSL-E212): an operand of no modelled kind.
export function boolLess(a: boolean, b: boolean): boolean {
  return a < b
}

export function bigintUnionLess(a: string | bigint, b: string | bigint): boolean {
  return a < b
}

export function optionalLess(a: string | undefined, b: string): boolean {
  // @ts-expect-error -- `a` may be undefined
  return a < b
}

export function boolUnionLess(a: string | boolean, b: string): boolean {
  return a < b
}

export function stringLessBoolUnion(a: string, b: string | boolean): boolean {
  return a < b
}

// An `unknown` value cast into an operand of a comparison: the cast itself is the refused unknown use (TSL-E101).
export function castLess(u: unknown, b: string): boolean {
  return (u as string) < b
}

export function castGreater(a: string, u: unknown): boolean {
  return a > (u as string)
}

export interface Box {
  readonly v: number
}

export function objectLess(a: Box, b: Box): boolean {
  // Objects compare by `valueOf` (ToPrimitive), which the model does not run.
  return a < b
}

// Two numbers keep the `num` comparison (one spelling per comparison).
export function numLess(a: number, b: number): boolean {
  return a < b
}

// Module constants: the translator's reference run evaluates each comparison before it emits the constant (T-OUT-17).
export const ORDERED = "apple" < "banana"
export const ASTRAL_FIRST = "\u{1F600}" <= "！"
export const SEGMENT_ORDER = compareSegments("10", 9)
export const SEGMENT_STRINGS = compareSegments("10", "9")
export const NAN_NEVER_LE = mixedLe("abc", 1)
export const NUMBER_GE = mixedGe(9, "10")
// `>` is strict: "10" > 10 is false (both are the number 10).
export const SAME_NOT_ABOVE = mixedGt("10", 10)
// Two equal strings pin strictness on the string branch: `<=` and `>=` hold, `<` and `>` do not.
export const SAME_STRING_LE = "a" <= "a"
export const SAME_STRING_NOT_LT = "a" < "a"
export const SAME_STRING_GE = "a" >= "a"
export const SAME_STRING_NOT_GT = "a" > "a"
// StringToNumber("1.5") is a fraction, whose value the number model erases: comparing it with 1 leaves the model.
export const FRACTION_SEGMENT = compareSegments("1.5", 1)
