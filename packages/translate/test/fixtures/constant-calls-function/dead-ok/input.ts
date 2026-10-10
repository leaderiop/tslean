// Everything here loads and has a value: a lambda only stored, a function nobody calls at load, the untaken branch of a
// conditional, and the constants read in declaration order.
export const F = (x: number): number => x + LATER
export function readLater(): number {
  return LATER
}
export const PICK: number = true ? 1 : LATER
export const LATER: number = 5
export const C: number = LATER
export const D: number = C + 1
export const USE: number = F(2)
export const FROM_FN: number = readLater()
export const E1: number = 1, E2: number = E1 + 1
