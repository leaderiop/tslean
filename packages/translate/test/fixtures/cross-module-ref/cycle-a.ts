// T-P2-55 fixture: cycle-a.ts and cycle-b.ts import each other (TypeScript
// resolves it; a Lean import cannot be cyclic).
import { g } from "./cycle-b.ts"

export const K = 1
export function f(n: number): number {
  return n > 0 ? g(n - 1) : 0
}
export function standalone(n: number): number {
  return n + K
}
