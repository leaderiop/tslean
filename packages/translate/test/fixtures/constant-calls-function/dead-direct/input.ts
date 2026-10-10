// `C` reads `LATER` before its declaration: a ReferenceError at load (the temporal dead zone).
export const C: number = LATER
export const LATER: number = 5
