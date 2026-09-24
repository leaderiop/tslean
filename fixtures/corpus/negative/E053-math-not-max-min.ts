// expect-reject: E053
// `Math.*` other than `Math.max`/`Math.min` with exactly two arguments is
// not in the v0 dialect.
export const f = (n: number): number => Math.pow(n, 2)
