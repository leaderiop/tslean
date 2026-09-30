// T-P2-29: `sort` call shapes the facade does not model stay the opaque
// external (never a guessed row), and a sort of a non-fresh receiver is
// refused (TSL-E313).
export const sortOneParam = (xs: readonly number[]): number[] => [...xs].sort((a) => a)
export const sortBools = (xs: readonly boolean[]): boolean[] => [...xs].sort()
export const sortOptional = (xs: readonly (number | undefined)[]): (number | undefined)[] => [...xs].sort((a, b) => (a ?? 0) - (b ?? 0))
export const sortUndefinedCmp = (xs: readonly number[]): number[] => [...xs].sort(undefined)
export const sortInPlace = (xs: number[]): number[] => xs.sort()
