/** T-P5-03b (EL-COMP-011 §2, §4 `sync`): Effect computations the translator refuses (TSL-E500), never emitting a JavaScript
 * exception as a typed failure. */
import { Context, Effect } from "effect"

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

/** An external (an ES call no form models, `Math.hypot`) called inside a gen body: its exception could not be routed
 * to the defect channel. */
export function externalInGen(n: number): Effect.Effect<number> {
  return Effect.gen(function* () {
    return Math.hypot(n, 1)
  })
}

export interface Box {
  readonly n: number
}

/** A plain function; the test marks it as writing its parameter (backward mode, which the front end does not admit yet,
 * T-OUT-03), so its call inside a gen body is the backward call the translator refuses. */
export function readBox(b: Box): number {
  return b.n
}

export function backwardInGen(n: number): Effect.Effect<number> {
  return Effect.gen(function* () {
    return readBox({ n })
  })
}

export interface Missing {
  readonly _tag: "Missing"
  readonly key: number
}

export interface Broken {
  readonly _tag: "Broken"
  readonly code: number
}

export type Fault = Missing | Broken

/** A variant record handed to `Effect.fail` at the union's channel: a value conversion into the channel (v0 limit). */
export function failVariant(n: number): Effect.Effect<number, Fault> {
  return Effect.fail<Fault>({ _tag: "Missing", key: n })
}

/** A `catchTag` handler that reads its variant, over a union of interfaces: the handler takes the declared interface
 * (with its tag), to which the union's variant record is converted. Emitted (T-P6-258). */
export function catchTagNamed(ea: Effect.Effect<number, Fault>): Effect.Effect<number, Fault> {
  return Effect.catchTag(ea, "Missing", (e) => Effect.succeed(e.key))
}

/** A protected effect that never succeeds, under a handler that does: the front end keeps one success type (TSL-E405). */
export function recoverNever(fb: Effect.Effect<never, Fault>): Effect.Effect<number> {
  return Effect.catch(fb, () => Effect.succeed(1))
}

export function catchTagNever(fb: Effect.Effect<never, Fault>): Effect.Effect<number, Fault> {
  return Effect.catchTag(fb, "Missing", () => Effect.succeed(2))
}

/** A `catch` whose handler succeeds with another type: the row's success is a union (`number | string`), into which
 * the protected effect's `number` would convert (v0 limit). */
export function catchWidens(ea: Effect.Effect<number, string>): Effect.Effect<number | string, never> {
  return Effect.catch(ea, (e) => Effect.succeed(e))
}

export interface Clock {
  readonly now: () => number
}

export const ClockTag = Context.Service<Clock>("t/Clock")

/** A port operation inside a `sync` thunk: lifted by `liftJs` (its exception would be a defect), so refused. */
export function syncPort(): Effect.Effect<number, never, Clock> {
  return Effect.gen(function* () {
    const c = yield* ClockTag
    return yield* Effect.sync(() => c.now())
  })
}
