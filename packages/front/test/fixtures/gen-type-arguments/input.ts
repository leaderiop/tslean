import { Context, Effect } from "effect"

export interface Len {
  readonly length: number
}

export interface Pair {
  readonly a: number
  readonly b: number
}

// the hole: an array lands at a record-typed success channel
export function hole(xs: ReadonlyArray<number>) {
  return Effect.gen<never, Len>(function* () {
    return xs
  })
}

// matching A
export function matching() {
  return Effect.gen<never, number>(function* () {
    return 1
  })
}

// widening: number[] -> ReadonlyArray<number>
export function widening(xs: number[]) {
  return Effect.gen<never, ReadonlyArray<number>>(function* () {
    return xs
  })
}

// narrowing target (a declared mutable array, returning a fresh array)
export function narrowing(xs: number[]) {
  return Effect.gen<never, number[]>(function* () {
    return xs
  })
}

// control: the declared type is compatible (a record of the same declaration)
export function control(p: Pair) {
  return Effect.gen<never, Pair>(function* () {
    return p
  })
}

// no explicit arguments
export function inferred(xs: ReadonlyArray<number>) {
  return Effect.gen(function* () {
    return xs
  })
}

// error type: Len declared, an array failure yielded
export function errorShape(xs: ReadonlyArray<number>) {
  return Effect.gen<Effect.Effect<never, Len>, number>(function* () {
    yield* Effect.fail(xs)
    return 1
  })
}

// declared generator return type
export function declaredReturn(xs: ReadonlyArray<number>) {
  return Effect.gen(function* (): Generator<never, Len> {
    return xs
  })
}

// a nested gen with explicit arguments
export function nested(xs: ReadonlyArray<number>) {
  return Effect.gen<never, number>(function* () {
    const inner = yield* Effect.gen<never, Len>(function* () {
      return xs
    })
    return inner.length
  })
}

// an opaque return: the block returns a call whose result is opaque
export function opaqueReturn(xs: ReadonlyArray<number>) {
  return Effect.gen<never, ReadonlyArray<number>>(function* () {
    return xs.slice(0)
  })
}

export interface Rule {
  readonly condition: string
  readonly effect: string
}

export interface NotedRule extends Rule {
  readonly note?: string
}

// a record with an extra optional field lands at a narrower declared record: the same exactness relation as an argument
export function excessField(noted: NotedRule) {
  return Effect.gen<never, Rule>(function* () {
    return noted
  })
}

// the control of the row above: the declared type is the value's own
export function sameRecord(noted: NotedRule) {
  return Effect.gen<never, NotedRule>(function* () {
    return noted
  })
}

// an opaque return: the call's result is an array, the declared type a record, reported once
export function opaqueIntoRecord(xs: ReadonlyArray<number>) {
  return Effect.gen<never, Len>(function* () {
    return xs.slice(0)
  })
}

// the declared type of the enclosing function names the success channel; the block's own (inferred) type is the array's
export function contextual(xs: ReadonlyArray<number>): Effect.Effect<Len> {
  return Effect.gen(function* () {
    return xs
  })
}

// a return in only one branch, both landing at the declared record
export function branches(xs: ReadonlyArray<number>, p: Pair, flag: boolean) {
  return Effect.gen<never, Len>(function* () {
    if (flag) return xs
    return p.a === 0 ? xs : xs
  })
}

// a record of the right shape lands at a declared record: accepted
export function recordIntoLen(p: Len) {
  return Effect.gen<never, Len>(function* () {
    return p
  })
}

export function plainExcess(noted: NotedRule): Rule {
  return noted
}
export function plainHole(xs: ReadonlyArray<number>): Len {
  return xs
}

export interface Clock {
  readonly now: () => Effect.Effect<number>
}

export const ClockTag = Context.Service<Clock>("app/Clock")

export interface Store {
  readonly get: (key: string) => Effect.Effect<number, string>
}

export const StoreTag = Context.Service<Store>("app/Store")

// the requirement channel: the declared Eff names both ports, the body yields one of them (an embedding, accepted)
export function requirementSubset() {
  return Effect.gen<Effect.Effect<never, never, Clock | Store>, number>(function* () {
    const clock = yield* ClockTag
    return 1 + (yield* clock.now())
  })
}

// the same requirement, declared exactly
export function requirementSame() {
  return Effect.gen<Effect.Effect<Clock, never, Clock>, number>(function* () {
    const clock = yield* ClockTag
    return yield* clock.now()
  })
}

export interface ClockPlus extends Clock {
  readonly zone: string
}

export const ClockPlusTag = Context.Service<ClockPlus>("app/ClockPlus")

// the requirement channel: the declared Eff names the Clock port, the body yields a port TypeScript accepts (a structural subtype) that is not one of the declared ones
export function requirementMismatch() {
  return Effect.gen<Effect.Effect<ClockPlus, never, Clock>, number>(function* () {
    yield* ClockPlusTag
    return 1
  })
}

// the error channel: the declared Eff names an error type, the body yields an effect that cannot fail (`never` embeds into any error type)
export function errorWiden() {
  return Effect.gen<Effect.Effect<never, string>, number>(function* () {
    yield* Effect.succeed(1)
    return 1
  })
}

// the requirement channel: a yielded block that needs two ports where the declared one names one (TypeScript accepts it: ClockPlus is a structural Clock)
export function requirementTooMany() {
  return Effect.gen<Effect.Effect<never, never, Clock>, number>(function* () {
    yield* Effect.gen<Effect.Effect<never, never, Clock | ClockPlus>, number>(function* () {
      yield* ClockTag
      yield* ClockPlusTag
      return 1
    })
    return 1
  })
}
