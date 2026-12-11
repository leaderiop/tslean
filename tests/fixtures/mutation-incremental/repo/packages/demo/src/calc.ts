// A small package for the exactness wrapper (tests/mutation-incremental.test.ts): every mutant is killed at the
// fixture's commit, sign's by the shared helper of calc.test.ts, clamp's lower bound by the value its beforeEach sets.
export function sign(value: number): string {
  return value >= 0 ? "non-negative" : "negative"
}

export function clamp(value: number, low: number, high: number): number {
  if (value < low) return low
  if (value > high) return high
  return value
}
