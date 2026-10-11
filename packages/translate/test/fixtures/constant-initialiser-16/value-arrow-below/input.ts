// @ts-ignore TS2448: the read of a block-scoped binding before its declaration is the subject (a ReferenceError at load)
export const R: (n: number) => number = later
export const later = (n: number): number => n + 1
