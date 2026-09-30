// T-P2-55 fixture: every reference to a.ts sits next to a declaration of b.ts
// spelled the same way. JavaScript reads a.ts's; so must the Lean model.
import { BAD, LIMIT as A_LIMIT, checked, seven, twice as aTwice } from "./a.ts"

export const LIMIT = 3
export const OTHER = A_LIMIT
// A string that is spelled like a TSIR id is a value, not a reference.
export const SPELLED = "v:c.ts#LIMIT"
export const USES_BAD = BAD
export function useA(n: number): number {
  return n + A_LIMIT
}
export function twice(n: number): number {
  return n * 3
}
export function viaA(n: number): number {
  return aTwice(n)
}
export function viaB(n: number): number {
  return twice(n)
}
export function useChecked(n: number): number {
  return checked(n) + 1
}
function callThunk(f: () => number): number {
  return f()
}
export function useSeven(): number {
  return callThunk(seven)
}
