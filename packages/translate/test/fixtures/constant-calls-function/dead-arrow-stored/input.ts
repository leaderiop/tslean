// Loads in Node: the lambda that reads `laterArrow` is only stored, never run, and `total` is a pure call.
export function total(n: number): number {
  return n + 1
}
export const C = { n: total(1), f: (x: number): number => laterArrow(x) }
export const laterArrow = (x: number): number => x + 1
