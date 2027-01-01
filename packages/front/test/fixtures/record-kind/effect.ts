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
/** A list or a record may hold a value of Effect, and the call may give back what it holds. */
export const assumedKindOfHeldList = (os: readonly Option.Option<number>[]): string => typeof Effect.succeed(os)
export const assumedKindOfHeldRecord = (h: { readonly o: Option.Option<number> }): string => typeof Effect.succeed(h)
export const knownKindOfRecord = (h: { readonly id: number }): string => typeof Effect.succeed(h)
const twice = (n: number): Effect.Effect<number> => Effect.succeed(n * 2)
export const knownKindOfNext = (n: number): string => typeof Effect.flatMap(Effect.succeed(n), (m) => Effect.succeed(m))
/** What `f` gives back is a caller's. */
export const assumedKindOfGiven = (f: (n: number) => Effect.Effect<number>): string => typeof Effect.flatMap(Effect.succeed(1), f)
/** What a function of the program gives back is followed. */
export const knownKindOfTwice = (n: number): string => typeof Effect.flatMap(twice(n), (m) => twice(m))
export const knownKindOfAll = (n: number): string => typeof Effect.all([twice(n), twice(n + 1)])
export const assumedKindOfAll = (o: Effect.Effect<number>, n: number): string => typeof Effect.all([twice(n), o])
/** The program makes the list, and not what it holds. */
export const assumedKindOfKept = (o: Option.Option<number>): string => {
  const os = [o]
  return typeof Effect.succeed(os)
}
/** The value from outside stands two calls deep. */
export const assumedKindOfDeep = (o: Option.Option<number>): string => typeof Effect.map(Effect.succeed(o), (held) => held)
export const knownKindOfSucceed = (n: number): string => {
  const e = Effect.succeed(n)
  return typeof e
}
/** A value that a `yield*` gives is the one that the other computation holds. */
export const assumedKindOfYielded = (o: Effect.Effect<{ readonly id: number }>) => Effect.gen(function* () {
  const held = yield* o
  return typeof held
})
