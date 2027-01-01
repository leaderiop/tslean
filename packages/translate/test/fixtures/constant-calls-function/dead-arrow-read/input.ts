// `H` READS the arrow function `laterArrow` (no call) above its declaration: a ReferenceError at load (the temporal dead zone).
export const H: (x: number) => number = true ? laterArrow : laterArrow
export const laterArrow = (x: number): number => x + 1
