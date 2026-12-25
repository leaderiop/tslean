import { Context, Effect } from "effect"

/** T-P6-240: arguments of a port operation that have no conversion to the parameter they land at, beside one that has. */
export interface B {
  readonly v: number
}
export interface O {
  readonly v: number
  readonly z?: number
}
export interface Port {
  readonly list: (ns: readonly number[]) => Effect.Effect<string>
  readonly lists: (...ls: readonly (readonly number[])[]) => Effect.Effect<string>
  readonly maybe: (o: O) => Effect.Effect<string>
  readonly maybes: (...os: readonly O[]) => Effect.Effect<string>
}
export const PortTag = Context.Service<Port>("t/Refused")

export function converted(b: number | undefined): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.list(b === undefined ? [] : [b])
  })
}
export function tupleAsList(t: readonly [number, number]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.list(t)
  })
}
export function tupleInRest(ns: readonly number[], t: readonly [number, number]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.lists(ns, t)
  })
}
/** The value may hold a `z` of any type, which `B` does not say. */
export function hidden(b: B): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.maybe(b)
  })
}
export function hiddenInRest(o: O, b: B): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.maybes(o, b)
  })
}
