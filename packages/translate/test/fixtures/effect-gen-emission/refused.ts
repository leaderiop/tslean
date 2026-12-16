/** T-P5-03b (EL-COMP-011 §2, §4 `sync`): Effect computations the translator refuses (TSL-E500), never emitting a JavaScript
 * exception as a typed failure. */
import { Effect } from "effect"

export function checked(n: number): number {
  if (n < 0) throw "negative"
  return n
}

export interface Bad {
  readonly code: number
}

/** A function that throws a declared type (the record `Bad`). */
export function strict(n: number): number {
  const bad: Bad = { code: n }
  if (n < 0) throw bad
  return n
}

/** Calling a declared thrower inside a gen body: its exception would be a defect, and the defect channel carries an
 * untyped value; refused, never a typed failure. */
export function declaredThrower(n: number): Effect.Effect<number> {
  return Effect.gen(function* () {
    return strict(n)
  })
}

/** `sync` cannot fail in the model: a thunk that may throw is refused. */
export function throwingSync(n: number): Effect.Effect<number> {
  return Effect.sync(() => checked(n))
}

/** A `throw` inside a gen body is a defect in JavaScript, never a typed failure: refused. */
export function throwInGen(n: number): Effect.Effect<number> {
  return Effect.gen(function* () {
    if (n < 0) throw "negative"
    return n
  })
}

/** A `try` inside a gen body: refused. */
export function tryInGen(n: number): Effect.Effect<number> {
  return Effect.gen(function* () {
    try {
      return checked(n)
    } catch {
      return 0
    }
  })
}

/** A `throw` inside a row callback: refused. */
export function throwInCallback(n: number): Effect.Effect<number> {
  return Effect.map(Effect.succeed(n), (x) => {
    if (x < 0) throw "negative"
    return x
  })
}

/** A function value called inside a gen body: its exception could not be routed to the defect channel. */
export function functionValue(f: (n: number) => number, n: number): Effect.Effect<number> {
  return Effect.gen(function* () {
    return f(n)
  })
}
