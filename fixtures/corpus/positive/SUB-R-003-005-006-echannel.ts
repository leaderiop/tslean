import { Effect } from "effect"

export type GateError = "Denied"

export const gate = (open: boolean): Effect.Effect<number, GateError> =>
  Effect.gen(function* () {
    if (open) {
      return 1
    }
    return yield* Effect.fail("Denied")
  })
