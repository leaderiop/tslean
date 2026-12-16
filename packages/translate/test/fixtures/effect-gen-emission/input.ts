/** T-P5-03b (EL-COMP-011 §10): `Effect` computations the translator emits. Every export runs in Node
 * (`Effect.runSync`, or `Effect.runSyncExit` for a failure or a defect) and in Lean on the same arguments. */
import { Effect } from "effect"

export interface Limit {
  readonly _tag: "Limit"
  readonly max: number
}

/** An opaque thrower (the thrown value has no declared type): inside an Effect computation its exception is a defect. */
export function checked(n: number): number {
  if (n < 0) throw "negative"
  return n
}

/** A function that never throws: generic in its error type, applied as it is. */
export function twice(n: number): number {
  return n * 2
}

export function doubled(n: number) {
  return Effect.gen(function* () {
    const a = yield* Effect.succeed(n)
    return twice(a)
  })
}

export function bounded(n: number, max: number): Effect.Effect<number, Limit> {
  return Effect.gen(function* () {
    if (n > max) return yield* Effect.fail({ _tag: "Limit" as const, max })
    return n
  })
}

export function liftedDefect(n: number): Effect.Effect<number> {
  return Effect.gen(function* () {
    const v = checked(n)
    return v + 1
  })
}

export function mapped(n: number): Effect.Effect<number> {
  return Effect.map(Effect.succeed(n), (x) => x + 1)
}

/** A callback that calls an opaque thrower: lifted, its exception is a defect. */
export function mappedDefect(n: number): Effect.Effect<number> {
  return Effect.map(Effect.succeed(n), (x) => checked(x))
}

export function chained(n: number, max: number): Effect.Effect<number, Limit> {
  return Effect.flatMap(Effect.succeed(n), (x) => bounded(x, max))
}

export function pureSync(n: number): Effect.Effect<number> {
  return Effect.sync(() => n)
}
