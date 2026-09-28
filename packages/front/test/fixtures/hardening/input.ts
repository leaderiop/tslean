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
