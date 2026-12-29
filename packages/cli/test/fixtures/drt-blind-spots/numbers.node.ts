// What Node runs of `numbers.ts`.
export const between = (x: number): boolean => x > 1 && x < 2
export const roundsUp = (x: number): boolean => Math.abs(x) < 6 && Math.abs(x) > 1 && Math.round(x) > Math.trunc(x)
export const samePart = (x: number, y: number): boolean => x !== y && Math.abs(x) > 1 && Math.trunc(x) === Math.trunc(y)
/** Agrees with every number. */
export const isNan = (x: number): boolean => x !== x
