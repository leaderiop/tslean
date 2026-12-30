import type { Effect, Result } from "effect"

/* T-P6-672: a library type with several arguments has no declaration either, and one that mentions the next level twice doubles with each level. */
export interface Point {
  readonly x: number
}
type E0 = Point
type E1 = Effect.Effect<E0, E0>
type E2 = Effect.Effect<E1, E1>
type E3 = Effect.Effect<E2, E2>
type E4 = Effect.Effect<E3, E3>
type E5 = Effect.Effect<E4, E4>
type E6 = Effect.Effect<E5, E5>
type E7 = Effect.Effect<E6, E6>
type E8 = Effect.Effect<E7, E7>
type E9 = Effect.Effect<E8, E8>
type E10 = Effect.Effect<E9, E9>
type E11 = Effect.Effect<E10, E10>
type E12 = Effect.Effect<E11, E11>
type R0 = Point
type R1 = Result.Result<R0, R0>
type R2 = Result.Result<R1, R1>
type R3 = Result.Result<R2, R2>
type R4 = Result.Result<R3, R3>
type R5 = Result.Result<R4, R4>
type R6 = Result.Result<R5, R5>
type R7 = Result.Result<R6, R6>
type R8 = Result.Result<R7, R7>
type R9 = Result.Result<R8, R8>
type R10 = Result.Result<R9, R9>
type R11 = Result.Result<R10, R10>
type R12 = Result.Result<R11, R11>

/** 15 nodes: written where it is mentioned. */
export function smallResult(r: R3): R3 {
  return r
}
export function sameResult(r: R12): R12 {
  return r
}
export function sameEffect(e: E12): E12 {
  return e
}
export interface Held {
  readonly result: R12
  readonly n: number
}
export function held(result: R12, n: number): Held {
  return { result, n }
}
//@ requires n > 0
//@ ensures __result > 0
export function counted(r: R12, n: number): number {
  return n
}
