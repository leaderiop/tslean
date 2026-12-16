// T-P6-47: the other half of the cycle of cycle-a.ts.
import type { A } from "./cycle-a.ts"

export class B {
  readonly n!: number
}

export interface HoldsA {
  readonly a: A
}
