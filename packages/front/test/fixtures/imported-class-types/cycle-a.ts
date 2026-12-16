// T-P6-47: the records of cycle-a.ts and cycle-b.ts name each other's types
// (A holds a B, HoldsA holds an A): an import cycle, which a Lean import
// cannot be. Extracted in module order, cycle-a.ts keeps A (B is admitted in
// its own module) and HoldsA, met second, is refused naming the cycle.
import type { B } from "./cycle-b.ts"

export class A {
  readonly b!: B
}
