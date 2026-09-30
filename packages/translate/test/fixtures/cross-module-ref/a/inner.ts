// T-P2-55 fixture: a module nested under a.ts's namespace. A bare `LIMIT`
// here resolves to a.ts's `LIMIT` (64) through the enclosing namespace, while
// JavaScript reads b.ts's (3).
import { LIMIT as B_LIMIT } from "../b.ts"
import { twice } from "../a.ts"

export function inner(n: number): number {
  return twice(n) + B_LIMIT
}
