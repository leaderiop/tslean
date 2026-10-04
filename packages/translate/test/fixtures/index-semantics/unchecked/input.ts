// Without `noUncheckedIndexedAccess` the checker types `xs[i]` as `T`, so the translator
// narrows the option (`getDM`, a model failure when the index is absent) or, for
// `const x = xs[i]`, keeps the option (the `keepsOption` path). Node gives `undefined`
// for a negative / fractional / NaN / out-of-range index; Lean must give `none` where the
// source tests for it, and fail the model (never a value) where it does not.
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
