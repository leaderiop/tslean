// `number` field compared against `Number.POSITIVE_INFINITY` anywhere in
// the module lowers to `Option Nat` instead of the default `Nat` — qadi's
// own FieldPath.ts `SpecShape.reach` idiom (only ever 1 or Infinity).
export interface Bound {
  readonly level: number
}

export const isUnbounded = (b: Bound): boolean => b.level === Number.POSITIVE_INFINITY

export const narrower = (a: Bound, b: Bound): boolean => a.level < b.level
