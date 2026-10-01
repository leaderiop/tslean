// T-P2-55 fixture: the module another module reads from, calls and shadows.
export const LIMIT = 64
// A constant the translator refuses (TSL-E502, a fallible initialiser).
export const BAD = LIMIT * 4
export function twice(n: number): number {
  return n * 2
}
export function checked(n: number): number {
  if (n < 0) {
    throw "negative"
  }
  return n
}
export function seven(): number {
  return 7
}
