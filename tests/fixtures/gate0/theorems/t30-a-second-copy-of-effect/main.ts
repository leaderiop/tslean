import { Effect } from "effect"
import { Fx } from "kit"
export const own = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => x + 1)
export const second = (n: number): Effect.Effect<number> => Fx.map(Fx.succeed(n), (x) => x + 1)
export const runs = (e: Effect.Effect<number>): number => Effect.runSync(e)
