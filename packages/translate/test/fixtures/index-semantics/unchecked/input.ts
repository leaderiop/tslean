// Without `noUncheckedIndexedAccess` the checker types `xs[i]` as `T`, a type ADR-EL-006 clause (e)
// does not take as evidence (T-P6-27): a read whose use needs the element (`return xs[i]`) is
// refused TSL-E246 at the read; the name of `const x = xs[i]` holds the option, and its uses are judged (T-P6-90).
// `xs[i]!` is the non-null assertion as with the flag on: the option unwrapped (`getDM`, a model
// failure when the index is absent). Node gives `undefined` for a negative / fractional / NaN /
// out-of-range index; Lean must fail the model (never a value) there.
export function plainAt(xs: number[], i: number): number {
  return xs[i]
}

export function plainStr(s: string, i: number): string {
  return s[i]
}

export function plainNarrowed(xs: number[], i: number): number {
  const x = xs[i]
  if (x === undefined) return -1
  return x
}

export function plainStrNarrowed(s: string, i: number): string {
  const c = s[i]
  if (c === undefined) return "none"
  return c
}

export function bang(xs: number[], i: number): number {
  return xs[i]!
}
