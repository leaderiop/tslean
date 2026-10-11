// `later` is an arrow `const`, not initialised when `C` runs: a ReferenceError at load.
// @ts-ignore TS2448: the read of a block-scoped binding before its declaration is the subject (a ReferenceError at load)
export const C: number = later(1)
export const later = (n: number): number => n + 1
