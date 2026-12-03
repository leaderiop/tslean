// A small package for the seeded re-run primitive (tests/mutation-ledger.test.ts): a few mutants, every one killed.
export function clamp(value: number, low: number, high: number): number {
  if (value < low) return low
  if (value > high) return high
  return value
}

export function sign(value: number): string {
  return value >= 0 ? "non-negative" : "negative"
}
