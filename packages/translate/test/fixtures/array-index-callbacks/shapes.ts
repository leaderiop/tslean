// T-P2-30: index-callback shapes the facade does NOT model stay the opaque
// external (never the short form, which would be a different program), and a
// callback with a side effect is refused.

// The array parameter: the facade passes (element, index) only.
export const withArray = (xs: readonly number[]): boolean => xs.every((x, i, arr) => x === arr.length - i)
// An optional index parameter is `number | undefined`, not the index type.
export const optionalIndex = (xs: readonly number[]): boolean => xs.some((x, i?: number) => x === i)
// A rest parameter.
export const restParams = (xs: readonly number[]): boolean => xs.every((...args: unknown[]) => args.length > 0)
// A `thisArg`.
export const withThisArg = (xs: readonly number[]): boolean => xs.every((x, i) => x === i, undefined)
// `reduce` observing the array.
export const reduceWithArray = (xs: readonly number[]): number => xs.reduce((acc, x, i, arr) => acc + x * i + arr.length, 0)
// A callback that counts its own calls (a captured `let` write): refused.
export const countingCalls = (xs: readonly number[]): number => {
  let calls = 0
  xs.every((x, i) => {
    calls += 1
    return x === i
  })
  return calls
}
// A predicate whose result JavaScript tests for truthiness (a number here):
// the facade rows take a Boolean predicate.
export const truthyIndex = (xs: readonly number[]): boolean => xs.some((_x, i) => i)
export const truthyValue = (xs: readonly number[]): boolean => xs.every((x) => x)
