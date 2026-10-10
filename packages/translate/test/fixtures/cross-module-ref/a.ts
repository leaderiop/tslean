// T-P2-55 fixture: the module another module reads from, calls and shadows.
export const LIMIT = 64
export function twice(n: number): number {
  return n * 2
}
export function checked(n: number): number {
  if (n < 0) {
    throw "negative"
  }
  return n
}
// A constant the translator refuses (TSL-E502): it calls a function that may throw (the module would not load in JavaScript).
export const BAD = checked(LIMIT)
export function seven(): number {
  return 7
}
