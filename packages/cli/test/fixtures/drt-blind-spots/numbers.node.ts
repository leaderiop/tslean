// What Node runs of `numbers.ts`.
export const between = (x: number): boolean => Math.abs(x) < 3 && Math.abs(x) > 1 && x !== Math.trunc(x)
export const roundsUp = (x: number): boolean => Math.abs(x) < 6 && Math.abs(x) > 1 && Math.round(x) > Math.trunc(x)
/** Agrees with every number. */
export const isNan = (x: number): boolean => x !== x
