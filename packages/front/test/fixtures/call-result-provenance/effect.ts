// T-P6-75: a function whose body is a generator block returns what the block builds (an `Effect`), not its `return`
// value: it has no fresh result whatever it returns.
import { Effect } from "effect"

export function genDate(t: number): Effect.Effect<Date> {
  return Effect.gen(function* () {
    return new Date(t)
  })
}
