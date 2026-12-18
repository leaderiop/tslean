import { Effect } from "effect"
import { succeed } from "effect/Effect"

export function one(): Effect.Effect<number> {
  return Effect.succeed(1)
}

export function named(): Effect.Effect<number> {
  return succeed(2)
}

export function twice(e: Effect.Effect<number>): Effect.Effect<number> {
  return Effect.map(e, (n) => n * 2)
}

export function block(): Effect.Effect<number> {
  return Effect.gen(function* () {
    return 3
  })
}

export function read(): Effect.Effect<number> {
  const f = Effect.succeed
  return f(4)
}

export function plain(x: number): number {
  return x + 1
}
