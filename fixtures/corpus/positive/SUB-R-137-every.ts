// `xs.every((x) => pred)` (single-parameter arrow) — vacuously true on `[]`,
// matching Array.prototype.every.
export const allPositive = (xs: ReadonlyArray<number>): boolean => xs.every((n) => n > 0)
