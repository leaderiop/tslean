import { Effect } from "effect"

export const simple = Effect.gen(function* () {
  const n: number = yield* Effect.succeed(1)
  return n + 1
})

export const unowned = function* () {
  yield* Effect.succeed(1)
}

export const bareYieldGen = Effect.gen(function* () {
  yield 1
  return 2
})
