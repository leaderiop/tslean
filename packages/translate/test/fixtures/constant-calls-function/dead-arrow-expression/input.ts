// A function EXPRESSION bound to a `const` is no more hoisted than an arrow: `C` reads it above its declaration.
export const C: number[] = true ? [1, 2].map(laterFn) : []
export const laterFn = function (x: number): number {
  return x + 1
}
