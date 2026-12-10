import type { Foo } from "./exists.ts"
import { Foo as ValueFoo } from "./exists.ts"

export interface Plan {
  readonly next: Plan | undefined
  readonly id: number
}

export const pickStep = <T>(value: T | undefined, fallback: T): T => {
  if (value === undefined) {
    return fallback
  }
  return value
}

export const usePlan = (plan: Plan): number => pickStep<Plan>(plan, plan).id

export const useFoo = (f: Foo, g: ValueFoo): number => f.a + g.a

/** T-P0-61: a logical assignment to an optional property reads the property's
 * symbol and declared type (`logicalLeft` in lower/stmt.ts); the panic sweep
 * (lower-panic.test.ts) faults both reads here. */
interface OptCount {
  n?: number
}

export const fillOptional = (x: number): number => {
  let o: OptCount = {}
  o.n ??= x
  const k = "n"
  o[k] ||= x
  return o.n ?? 0
}
