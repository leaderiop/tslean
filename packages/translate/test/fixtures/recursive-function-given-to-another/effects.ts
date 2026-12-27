/** T-P6-358: a recursive function that is called when an Effect value runs. */
import { Effect } from "effect"

export const inCallback = (n: number): Effect.Effect<number> => (n <= 0 ? Effect.succeed(0) : Effect.flatMap(Effect.succeed(n - 1), (x) => inCallback(x)))
export const inGenerator = (n: number): Effect.Effect<number> =>
  Effect.gen(function* () {
    if (n <= 0) return 0
    const m = yield* inGenerator(n - 1)
    return m + 1
  })
/** The call is made where the value is. */
export const mapped = (n: number): Effect.Effect<number> => (n <= 0 ? Effect.succeed(0) : Effect.map(mapped(n - 1), (x) => x + 1))
/** A value of the Effect library is only made: nothing runs. */
export const effectFirst = (n: number): number => {
  let g: (n: number) => number = effectFirst
  try {
    const e = Effect.succeed(n)
    const both = [e, e].length
    g = (x) => x + both
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : effectFirst(n - 1)
}
