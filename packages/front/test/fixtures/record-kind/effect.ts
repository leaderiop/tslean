import { Effect, Option } from "effect"

/** T-P6-843: a type of Effect is an interface as well, so a function that was given its members has it. */
export const assumedKindOfOption = (o: Option.Option<number>): string => typeof o
export const assumedListOfOption = (o: Option.Option<number>): boolean => Array.isArray(o)
export const assumedKindOfEffect = (o: Effect.Effect<number>): string => typeof o
export const assumedKindOfMapped = (o: Option.Option<number> | undefined): string => typeof o
export const knownTruthOfOption = (o: Option.Option<number> | undefined): number => (o ? 1 : 2)
/** Effect may give back the value it was given. */
export const assumedKindOfWrapped = (o: Effect.Effect<number>): string => typeof Effect.map(o, (n) => n)
export const assumedKindOfNext = (o: Effect.Effect<number>): string => typeof Effect.flatMap(Effect.succeed(1), () => o)
const twice = (n: number): Effect.Effect<number> => Effect.succeed(n * 2)
export const knownKindOfNext = (n: number): string => typeof Effect.flatMap(Effect.succeed(n), (m) => Effect.succeed(m))
/** What `f` gives back is a caller's. */
export const assumedKindOfGiven = (f: (n: number) => Effect.Effect<number>): string => typeof Effect.flatMap(Effect.succeed(1), f)
/** What a function of the program gives back is followed. */
export const knownKindOfTwice = (n: number): string => typeof Effect.flatMap(twice(n), (m) => twice(m))
export const knownKindOfSucceed = (n: number): string => {
  const e = Effect.succeed(n)
  return typeof e
}
/** A value that a `yield*` gives is the one that the other computation holds. */
export const assumedKindOfYielded = (o: Effect.Effect<{ readonly id: number }>) => Effect.gen(function* () {
  const held = yield* o
  return typeof held
})
