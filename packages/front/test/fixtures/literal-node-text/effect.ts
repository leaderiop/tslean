// T-P2-50: Effect tags and service keys are the literals' exact values (the
// API's text drops a leading U+FEFF, so `"\uFEFFBoom"` read as `"Boom"`).
import { Context, Effect } from "effect"
import * as Data from "effect/Data"

export class Plain extends Data.TaggedError("Boom")<{ readonly n: number }> {}
export class Bommed extends Data.TaggedError("\uFEFFBoom")<{ readonly n: number }> {}
export type Booms = Plain | Bommed

export const boomTag = (e: Booms): string => e._tag
export const isBommed = (e: Booms): boolean => e._tag === "\uFEFFBoom"
export const boomCode = (e: Booms): number => {
  switch (e._tag) {
    case "Boom":
      return 1
    case "\uFEFFBoom":
      return 2
  }
}

export const catchBommed = (eff: Effect.Effect<number, Booms>): Effect.Effect<number, Plain> =>
  Effect.catchTag(eff, "\uFEFFBoom", (e) => Effect.succeed(e.n))

export interface Clock {
  readonly now: () => Effect.Effect<number>
}
export const ClockTag = Context.Service<Clock>("\uFEFFapp/Clock")
export const readClock = (): Effect.Effect<number, never, Clock> =>
  Effect.gen(function* () {
    const clock = yield* ClockTag
    return yield* clock.now()
  })
