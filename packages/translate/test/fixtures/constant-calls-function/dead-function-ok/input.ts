// Loads in Node and has values: a function DECLARATION is hoisted, so it may be passed and read above its place; an arrow `const`
// declared before the constant is initialised; a stored lambda that reads the later arrow is only run after it.
export const FROM_HOISTED: number[] = [1, 2].map(hoisted)
// The returned function is called inside a lambda: handing it to `map` directly would hand a function value whose body is
// not in the program the receiver, which R-External refuses (T-P3-10, TSL-E309).
export const VIA_HOISTED_RETURN: number[] = [1, 2].map((x) => {
  const f = pickHoisted()
  return f(x)
})
export function hoisted(x: number): number {
  return x + 1
}
export function pickHoisted(): (x: number) => number {
  return hoisted
}
export const earlyArrow = (x: number): number => x * 2
export const FROM_EARLY: number[] = [1, 2].map(earlyArrow)
export const STORED = (x: number): number => laterArrow(x) + 1
export const laterArrow = (x: number): number => x + 1
export const AFTER: number = STORED(1)
