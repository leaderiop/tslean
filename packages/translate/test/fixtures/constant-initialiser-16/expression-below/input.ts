// A function EXPRESSION bound to a `const` is no declaration: it is not hoisted either.
export const C: number = later(1)
export const later = function (n: number): number {
  return n + 1
}
