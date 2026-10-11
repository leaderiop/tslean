// `later` is an arrow `const`, not initialised when `C` runs: a ReferenceError at load.
export const C: number = later(1)
export const later = (n: number): number => n + 1
