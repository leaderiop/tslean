/** T-P6-259: the same calls inside an Effect computation, where a JavaScript exception is a defect. */
import { Effect } from "effect"
import { far } from "./elsewhere.ts"

const five = (): number => 5
const checked = (n: number): number => {
  if (n < 0) throw "negative"
  return n
}
const refuses = (): number => checked(-1)
const twice = (n: number): number => n * 2

const held: () => number = five
const maybe: (() => number) | undefined = five
const heldRefuses: () => number = refuses
const maybeRefuses: (() => number) | undefined = refuses
const heldTwice: (n: number) => number = twice
const heldChecked: (n: number) => number = checked

export const calls = (n: number): Effect.Effect<number> =>
  Effect.gen(function* () {
    const a = yield* Effect.succeed(n)
    return a + held() + far()
  })
export const callsNarrowed = (n: number): Effect.Effect<number> => Effect.gen(function* () { return maybe === undefined ? 0 : maybe() + n })
export const callsWithArgument = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => heldTwice(x))
export const callsInSync = (n: number): Effect.Effect<number> => Effect.sync(() => held() + n)
export const defect = (n: number): Effect.Effect<number> => Effect.gen(function* () { return heldRefuses() + n })
export const defectNarrowed = (n: number): Effect.Effect<number> => Effect.gen(function* () { return maybeRefuses === undefined ? 0 : maybeRefuses() + n })
export const defectWithArgument = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => heldChecked(x))
export const refusedSync = (n: number): Effect.Effect<number> => Effect.sync(() => heldRefuses() + n)
