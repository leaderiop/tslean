// A small package for the timeout re-confirmation (tests/mutation-timeouts.test.ts): `settle` has mutants that never
// settle its promise (time-based Timeouts that repeat), `double` is tested only by a test file the test lists as
// known-flaky (kills by flaky tests only), `clamp` is tested by an ordinary test file.
export function settle(fast: boolean): Promise<string> {
  return new Promise((resolve) => setTimeout(() => resolve("settled"), fast ? 0 : 3_600_000))
}

export function double(value: number): number {
  return value * 2
}

export function clamp(value: number, low: number, high: number): number {
  if (value < low) return low
  if (value > high) return high
  return value
}
