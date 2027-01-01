import { Effect } from "effect"
/** an Effect reads when it runs, not when it is made: the caller can write between the two */
export const size = (a: readonly number[]): Effect.Effect<number> => Effect.sync(() => a.length)
export const chained = (a: readonly number[], first: Effect.Effect<number>): Effect.Effect<number> => Effect.map(first, (n) => n + a.length)
export const made = (a: readonly number[], first: Effect.Effect<number>): Effect.Effect<number> => Effect.gen(function* () { const n = yield* first; return n + a.length })
export const later = (a: readonly number[]): Effect.Effect<number> => Effect.map(Effect.succeed(1), (n) => n + a.length)
export const now = (a: readonly number[]): Effect.Effect<number> => Effect.succeed(a.length)
