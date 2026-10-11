// @ts-ignore TS2448: the read of a block-scoped binding before its declaration is the subject (a ReferenceError at load)
export const C: number = f(1), f = (n: number): number => n + 1
