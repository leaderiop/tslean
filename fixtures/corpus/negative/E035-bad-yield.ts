// expect-reject: E035
import { Effect } from "effect"

const step = (): number => 1

export const run = (): Effect.Effect<number, string> =>
  Effect.gen(function* () {
    return yield* step()
  })
