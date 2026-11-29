// T-FLOW-25: `a ?? b` with a left operand that is not an `Option` and a fallible right operand (one that needs
// bindings: an index read under `!` or `as`). The left operand is never `null`/`undefined`, so the right operand
// is dead (ECMA-262 §13.13.2): it is never evaluated, and its model failure (an out-of-range index) never surfaces.

// A plain non-option left operand.
export const plainN = (n: number, xs: number[], i: number): number => n ?? xs[i]!
// `a!` makes the left operand a `number`: defined `a` is the value; `undefined` `a` is the ASSUMED assertion violated.
export const bangL = (a: number | undefined, xs: number[], i: number): number => (a!) ?? xs[i]!
// `a as number` makes the left operand a `number`; the right operand is a cast index read.
export const castL = (a: number | undefined, xs: number[], i: number): number => (a as number) ?? (xs[i] as number)
// A string left operand: `""` is not nullish, `??` keeps it.
export const strL = (s: string, xs: string[], i: number): string => s ?? xs[i]!
// The control: an option left operand keeps its `match` (the right operand runs in the `none` arm).
export const optL = (o: number | undefined, xs: number[], i: number): number => o ?? xs[i]!
// A non-option left operand with a pure right operand (the form without bindings, unchanged).
export const pureR = (n: number, d: number): number => n ?? d
