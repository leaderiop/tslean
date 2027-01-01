import { Effect } from "effect"
const pos = (n: number): Effect.Effect<number, "Neg"> => (n < 0 ? Effect.fail("Neg") : Effect.succeed(n))
export const two = (a: number, b: number): Effect.Effect<number, "Neg"> => Effect.gen(function* () { const x = yield* pos(a); const y = yield* pos(b); return x * 10 + y })
export const tagOf = (n: number): Effect.Effect<string> => Effect.gen(function* () { const r = yield* Effect.result(pos(n)); return r._tag })
export const caught = (n: number): Effect.Effect<number> => Effect.catch(pos(n), () => Effect.succeed(-1))
export const unused = (n: number): Effect.Effect<number> => Effect.gen(function* () { const e = pos(-1); return n })
export const again = (n: number): Effect.Effect<number> => Effect.gen(function* () { const e = Effect.succeed(n); const a = yield* e; const b = yield* e; return a + b })
export const stops = (): Effect.Effect<number> => Effect.gen(function* () { return 1 + 0.1 })
export const stops2 = (): Effect.Effect<number> => Effect.gen(function* () { return 1 + 0.2 })
