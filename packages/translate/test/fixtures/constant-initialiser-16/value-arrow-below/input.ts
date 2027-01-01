// The arrow is only read as a value, by a hoisted function: nothing calls it, and it is not initialised when `R` is.
export const R: (n: number) => number = true ? pick() : pick()
export function pick(): (n: number) => number {
  return later
}
export const later = (n: number): number => n + 1
