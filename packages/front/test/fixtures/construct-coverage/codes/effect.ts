import { Context, Effect, Layer } from "effect"
export interface ClockShape { readonly now: () => Effect.Effect<number> }
export class Clock extends Context.Service<Clock, ClockShape>()("app/Clock") {}
interface Solo { readonly _tag: "Solo"; readonly n: number }
// code: refused TSL-E401
export const e401 = (): Effect.Effect<never> => Effect.die("boom")
// code: refused TSL-E402
export const e402: Layer.Layer<Clock> = Layer.succeed(Clock, { now: () => Effect.succeed(1) })
// code: refused TSL-E403
export const e403 = (): string => Clock.key
// code: refused TSL-E404
export const e404 = (flag: boolean): Effect.Effect<number> => Effect.gen(function* () { if (flag) throw new Error("boom"); return 1 })
// code: refused TSL-E405
export const e405 = (ea: Effect.Effect<number, Solo>): Effect.Effect<number> => Effect.catchTag(ea, "Solo", () => Effect.succeed(0))
// code: refused TSL-E252
export const e252 = (): Effect.Effect<number> => Effect.gen(function* () { yield Effect.succeed(1) as never; return 1 })
