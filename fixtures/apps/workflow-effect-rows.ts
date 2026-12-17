/**
 * T-BLT-22 — the Effect adapter's admitted rows as a corpus module (EL-COMP-011 §4 and §7, D-03 §6).
 *
 * Every `pkg:effect/Effect` libCall row the adapter lowers, in one small lookup workflow: `succeed`, `fail`,
 * `sync`, `map`, `flatMap`, `catchTag`, `catch`, `result`, `option`, `all` and `gen`. Before T-P5-03b lifted the
 * TSL-E400 gate these calls lived only in the test-only adapter goldens (T-BLT-18); the verified corpus now
 * carries them (TSIR goldens, Lean corpus, the corpus report). No clock, no IDs, no randomness.
 */
import { Effect, Option, Result } from "effect"

/** The typed failures: a `_tag` union, so `catchTag` can select a variant. */
export interface NotFound {
  readonly _tag: "NotFound"
  readonly key: number
}

export interface TooLarge {
  readonly _tag: "TooLarge"
  readonly key: number
}

export type LookupError = NotFound | TooLarge

/** A lookup that fails typed: a key of zero or below is missing, any other key is found. Each error is a fresh
 * literal widened to the channel's union (`as LookupError`), so the external `Effect.fail` owns it (EL-COMP-007 §9
 * R-External) and its argument already has the channel's type (EL-COMP-011 §4). */
export const lookup = (key: number): Effect.Effect<number, LookupError> => {
  if (key <= 0) {
    return Effect.fail({ _tag: "NotFound", key } as LookupError)
  }
  return Effect.succeed(key * 10)
}

export const succeedRow = (n: number): Effect.Effect<number> => Effect.succeed(n)

export const failRow = (key: number): Effect.Effect<number, LookupError> => Effect.fail({ _tag: "NotFound", key } as LookupError)

export const syncRow = (n: number): Effect.Effect<number> => Effect.sync(() => n + 1)

export const mapRow = (key: number): Effect.Effect<number, LookupError> => Effect.map(lookup(key), (n) => n * 2)

export const flatMapRow = (key: number): Effect.Effect<number, LookupError> =>
  Effect.flatMap(lookup(key), (n) => Effect.succeed(n + 1))

export const catchTagRow = (key: number): Effect.Effect<number, LookupError> =>
  Effect.catchTag(lookup(key), "NotFound", () => Effect.succeed(0))

export const catchRow = (key: number): Effect.Effect<number, string> => Effect.catch(lookup(key), (e) => Effect.fail(e._tag))

export const resultRow = (key: number): Effect.Effect<Result.Result<number, LookupError>> => Effect.result(lookup(key))

export const optionRow = (key: number): Effect.Effect<Option.Option<number>> => Effect.option(lookup(key))

export const allRow = (n: number, label: string): Effect.Effect<[number, string]> =>
  Effect.all([Effect.succeed(n), Effect.succeed(label)])

export const genRow = (key: number): Effect.Effect<number, LookupError> =>
  Effect.gen(function* () {
    const n = yield* lookup(key)
    if (n > 100) {
      return yield* Effect.fail({ _tag: "TooLarge", key } as LookupError)
    }
    return n + 1
  })
