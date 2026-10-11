// A record field that holds the arrow function is evaluated when the record is built.
export const R = { f: laterArrow, n: 1 }
export const laterArrow = (x: number): number => x + 1
