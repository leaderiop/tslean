import { Effect } from "effect"

export const wrapped = (n: number): Effect.Effect<number> =>
  Effect.gen(function* () {
    return n + 1
  })
