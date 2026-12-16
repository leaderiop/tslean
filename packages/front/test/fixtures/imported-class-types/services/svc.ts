// T-P6-47: Effect service classes (EL-COMP-011 §5), named by type in svc-use.ts.
// They are the Effect adapter's ports, never user record classes of their module.
import { Context } from "effect"

/** A readable class-form port. */
export class Clock extends Context.Service<Clock, { readonly now: number }>()("app/Clock") {}

/** A class-form port the checker cannot read (its shape is an infinite literal, T-CHK-38). */
export class Bad extends Context.Service<Bad, 1e999>()("app/Bad") {}
