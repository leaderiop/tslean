/** A two-type-argument const-form service port, `Context.Service<Id, Shape>("key")` (T-CHK-13, T-CHK-05 reviewer gap 2): the
 * port's IDENTITY is its first type argument and its SHAPE the second. Two ports share one shape and differ in identity, so a
 * port found by its shape (mutation M4b) is the wrong port: each reader below needs exactly its own port. */
import { Context, Effect } from "effect"

export interface PortShape {
  readonly read: () => Effect.Effect<number>
}

export interface IdA {
  readonly idA: string
}

export interface IdB {
  readonly idB: string
}

export const PortA = Context.Service<IdA, PortShape>("app/PortA")

export const PortB = Context.Service<IdB, PortShape>("app/PortB")

export const readA = (): Effect.Effect<number, never, IdA> =>
  Effect.gen(function* () {
    const port = yield* PortA
    return yield* port.read()
  })

export const readB = (): Effect.Effect<number, never, IdB> =>
  Effect.gen(function* () {
    const port = yield* PortB
    return yield* port.read()
  })

export const readBoth = (): Effect.Effect<number, never, IdA | IdB> =>
  Effect.gen(function* () {
    const a = yield* PortA
    const b = yield* PortB
    return (yield* a.read()) + (yield* b.read())
  })
