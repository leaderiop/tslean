// `pick` returns the arrow function declared after `C`; `C` calls `pick` at load, so the arrow is read in its dead zone.
export function pick(): (x: number) => number {
  return laterArrow
}
// The returned function is called inside a lambda: handing it to `map` directly would hand a function value whose body is
// not in the program the receiver, which R-External refuses (T-P3-10, TSL-E309).
export const C: number[] = [1, 2].map((x) => {
  const f = pick()
  return f(x)
})
export const laterArrow = (x: number): number => x + 1
