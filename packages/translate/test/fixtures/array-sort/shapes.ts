// T-P2-29: `sort` call shapes the facade does not model stay the opaque
// external (never a guessed row), and a sort of a non-fresh receiver is
// refused (TSL-E313). A comparator of one parameter has a row (T-P6-261).
export const sortOneParam = (xs: readonly number[]): number[] => [...xs].sort((a) => a)
export const sortBools = (xs: readonly boolean[]): boolean[] => [...xs].sort()
export const sortOptional = (xs: readonly (number | undefined)[]): (number | undefined)[] => [...xs].sort((a, b) => (a ?? 0) - (b ?? 0))
export const sortUndefinedCmp = (xs: readonly number[]): number[] => [...xs].sort(undefined)
export const sortInPlace = (xs: number[]): number[] => xs.sort()
// Reviewer (T-P2-29): a comparator with a side effect is never lowered: the
// model calls it on every ordered pair, an engine on the pairs it chooses, so
// the effect would count differently (a captured `let` is TSL-E302, a
// captured collection's mutation TSL-E313).
export const sortCountingCalls = (xs: readonly number[]): number => {
  let calls = 0
  ;[...xs].sort((a, b) => {
    calls = calls + 1
    return a - b
  })
  return calls
}
export const sortRecordingCmp = (xs: readonly number[]): number[] => {
  const seen = new Set<number>()
  return [...xs].sort((a, b) => {
    seen.add(a)
    return a - b
  })
}
