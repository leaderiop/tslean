// expect-reject: E026
// CCR-EL-088: `soleOr` (SUB-R-204) only recognizes `arr.length === 1 ?
// arr[0] : fallback` when BOTH sides name the SAME identifier — a ternary
// whose `.length` check and index read name DIFFERENT arrays still falls
// through to the ordinary array-indexing rule, which refuses honestly
// rather than this guessing which array was meant.
export const pick = (a: ReadonlyArray<string>, b: ReadonlyArray<string>, fallback: string): string =>
  a.length === 1 ? b[0] : fallback
