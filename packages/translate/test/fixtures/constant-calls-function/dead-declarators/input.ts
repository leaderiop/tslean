// One statement declares both: they share a span, and JavaScript initialises them left to right, so C reads LATER too early.
export const C: number = true ? LATER : 0, LATER: number = 5
