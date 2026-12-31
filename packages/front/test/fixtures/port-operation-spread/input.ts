import { Context, Effect } from "effect"

/** T-P6-249: which spread arguments of a port operation are packed, which are refused, and what the call assumes. */
export interface B {
  readonly v: number
}
export interface Port {
  readonly all: (...ns: readonly number[]) => Effect.Effect<string>
  readonly records: (n: number, ...bs: readonly B[]) => Effect.Effect<string>
  readonly sized: (...ls: readonly { readonly length: number }[]) => Effect.Effect<string>
  readonly texts: (...ts: readonly string[]) => Effect.Effect<string>
  readonly calls: (...fs: readonly ((n: number) => number)[]) => Effect.Effect<string>
  readonly list: (n: number, ns: readonly number[]) => Effect.Effect<string>
  readonly fixed: (a: number, b?: number) => Effect.Effect<string>
  readonly opt: (a: number, b?: number, ...ns: readonly number[]) => Effect.Effect<string>
}
export const PortTag = Context.Service<Port>("t/Front")

export function packed(ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all(1, ...ns, 2)
  })
}
export function empty(): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.records(1)
  })
}
export function items(b: B): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.records(1, b)
  })
}
export function spreads(bs: readonly B[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.records(1, ...bs)
  })
}
export function omitted(): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.opt(1)
  })
}
export function tupleInRest(t: readonly [number, number]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all(...t)
  })
}
export function setInRest(ns: ReadonlySet<number>): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.all(...ns)
  })
}
/** The last parameter is a list and no rest parameter: the list is the caller's. */
export function lastList(ns: readonly number[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.list(1, ns)
  })
}
export interface After {
  readonly after: (n: number, ...ns: readonly number[]) => Effect.Effect<string>
}
export class Svc extends Context.Service<Svc, After>()("t/FrontAccessor") {
  static readonly after = (n: number, ...ns: readonly number[]) => Svc.use((p) => p.after(n, ...ns))
}
export function accessor(ns: readonly number[]): Effect.Effect<string, never, Svc> {
  return Svc.after(1, ...ns, 2)
}
export function functions(f: (n: number) => number): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.calls(f)
  })
}
export function textOrListInRest(ts: string | readonly string[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.texts(...ts)
  })
}
export function listsAtRecords(xss: readonly (readonly number[])[]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.sized(...xss)
  })
}
export function tupleAtFixed(t: readonly [number, number]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.fixed(...t)
  })
}
export function tupleAcross(t: readonly [number, number]): Effect.Effect<string, never, Port> {
  return Effect.gen(function* () {
    const p = yield* PortTag
    return yield* p.opt(...t)
  })
}
