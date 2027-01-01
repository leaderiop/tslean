// A function EXPRESSION bound to a `const` is no declaration: it is not hoisted either, and `viaLater` is.
export const C: number = true ? viaLater(1) : 0
export function viaLater(n: number): number {
  return later(n)
}
export const later = function (n: number): number {
  return n + 1
}
