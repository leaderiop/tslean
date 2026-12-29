import { Effect } from "effect"
// YieldExpression: modelled
// FunctionExpression: modelled
export const yieldsStar = (n: number): Effect.Effect<number> => Effect.gen(function* () { const a = yield* Effect.succeed(n); return a + 1 })
// YieldExpression: refused TSL-E252
export const yieldsBare = (): Effect.Effect<number> => Effect.gen(function* () { yield Effect.succeed(1) as never; return 1 })
