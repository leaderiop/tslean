// A lambda passed to `map` runs at load.
export const C: number[] = [1, 2].map((x) => x + LATER)
export const LATER = 5
