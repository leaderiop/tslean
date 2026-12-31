// T-P2-53: `toSorted` call shapes the facade does not model stay the opaque
// external (never a guessed row), exactly like `sort`'s (T-P2-29). A comparator of one parameter has a
// row (T-P6-261).
export const toSortedOneParam = (xs: readonly number[]): number[] => xs.toSorted((a) => a)
export const toSortedBools = (xs: readonly boolean[]): boolean[] => xs.toSorted()
export const toSortedOptional = (xs: readonly (number | undefined)[]): (number | undefined)[] => xs.toSorted((a, b) => (a ?? 0) - (b ?? 0))
export const toSortedOptionalDefault = (xs: readonly (string | undefined)[]): (string | undefined)[] => xs.toSorted()
export const toSortedUndefinedCmp = (xs: readonly number[]): number[] => xs.toSorted(undefined)
export const toSortedRecordsDefault = (xs: readonly { readonly n: number }[]): { readonly n: number }[] => xs.toSorted()
// A comparator with a side effect is never lowered (the model calls it on
// every ordered pair, an engine on the pairs it chooses).
export const toSortedCountingCalls = (xs: readonly number[]): number => {
  let calls = 0
  xs.toSorted((a, b) => {
    calls = calls + 1
    return a - b
  })
  return calls
}
export const toSortedRecordingCmp = (xs: readonly number[]): number[] => {
  const seen = new Set<number>()
  return xs.toSorted((a, b) => {
    seen.add(a)
    return a - b
  })
}
