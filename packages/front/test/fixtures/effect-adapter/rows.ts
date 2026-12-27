/** The admitted rows of EL-COMP-011 §4 and §7, data-first (T-P5-02). */
import { Effect, Option, Result } from "effect"
import type { AppError, Empty } from "./data.ts"

export const succeedRow = (): Effect.Effect<number> => Effect.succeed(1)

export const failRow = (e: AppError): Effect.Effect<number, AppError> => Effect.fail(e)

export const syncRow = (n: number): Effect.Effect<number> => Effect.sync(() => n + 1)

export const mapRow = (ea: Effect.Effect<number, AppError>): Effect.Effect<number, AppError> => Effect.map(ea, (n) => n * 2)

export const flatMapRow = (ea: Effect.Effect<number, AppError>): Effect.Effect<number, AppError> =>
  Effect.flatMap(ea, (n) => Effect.succeed(n + 1))

export const catchTagRow = (ea: Effect.Effect<number, AppError>): Effect.Effect<number, AppError> =>
  Effect.catchTag(ea, "NotFound", () => Effect.succeed(0))

export const catchRow = (ea: Effect.Effect<number, AppError>): Effect.Effect<number, string> =>
  Effect.catch(ea, (e) => Effect.fail(e._tag))

export const orElseRow = (fst: Effect.Effect<number, AppError>, snd: Effect.Effect<number>): Effect.Effect<number> =>
  Effect.catch(fst, () => snd)

export const resultRow = (ea: Effect.Effect<number, AppError>): Effect.Effect<Result.Result<number, AppError>> =>
  Effect.result(ea)

export const optionRow = (ea: Effect.Effect<number, AppError>): Effect.Effect<Option.Option<number>> =>
  Effect.option(ea)

export const allRow = (a: Effect.Effect<number>, b: Effect.Effect<string>): Effect.Effect<[number, string]> =>
  Effect.all([a, b])

export const genRow = (ea: Effect.Effect<number, AppError>, onNegative: AppError): Effect.Effect<number, AppError> =>
  Effect.gen(function* () {
    const n = yield* ea
    if (n < 0) {
      return yield* Effect.fail(onNegative)
    }
    return n + 1
  })

/** A pure helper the Effect body calls: extracted on its own (the factoring
 * TSL-E400's hint recommends). */
export const bump = (n: number): number => n + 1

/** One data class of another module: its record has the tag there and here. */
export const emptyTagThere = (e: Empty): string => e._tag
