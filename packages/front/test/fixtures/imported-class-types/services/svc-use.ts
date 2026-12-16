// T-P6-47: service classes of another module named by type stay the Effect
// adapter's: never mapped as a record class of their module.
import type { Bad, Clock } from "./svc.ts"

export function useClock(c: Clock): Clock {
  return c
}

export function useBad(b: Bad): Bad {
  return b
}
