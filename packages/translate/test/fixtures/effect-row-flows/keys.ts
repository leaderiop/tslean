import { Effect } from "effect"

/** T-P6-342: what a computation gives is known, and the keys of the computation itself are not: the front end refuses to list them. */

const made = (n: number): Effect.Effect<number> => Effect.succeed(n)
export const keysOfLocal = (n: number): number => {
  const e: Effect.Effect<number> = Effect.succeed(n)
  return Object.keys(e).length
}
export const keysOfResult = (n: number): number => Object.keys(made(n)).length
