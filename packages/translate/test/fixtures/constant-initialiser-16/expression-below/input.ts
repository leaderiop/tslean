// A function EXPRESSION bound to a `const` is no declaration: it is not hoisted either.
// @ts-ignore TS2448: the read of a block-scoped binding before its declaration is the subject (a ReferenceError at load)
export const C: number = later(1)
export const later = function (n: number): number {
  return n + 1
}
