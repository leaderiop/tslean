import { Effect } from "effect"
export const yielded = (e: Effect.Effect<number>): Effect.Effect<number> => Effect.gen(function* () { const n = yield* e; return n })
export const mapped = (e: Effect.Effect<number>): Effect.Effect<number> => Effect.map(e, (n) => n)
export const kept = (e: Effect.Effect<number>): Effect.Effect<number> => e
