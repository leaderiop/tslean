// T-P6-47: the other half of the cycle of cycle-a.ts.
import type { A } from "./cycle-a.ts"
import type { Sym } from "./cycle-c.ts"

export class B {
  readonly n!: number
}

export interface HoldsSym {
  readonly sym: Sym
}

export interface HoldsA {
  readonly a: A
}
