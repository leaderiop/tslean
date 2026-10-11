// `pick` returns the arrow function declared after `C`; `C` calls `pick` at load, so the arrow is read in its dead zone.
export function pick(): (x: number) => number {
  return laterArrow
}
export const C: number[] = [1, 2].map(pick())
export const laterArrow = (x: number): number => x + 1
