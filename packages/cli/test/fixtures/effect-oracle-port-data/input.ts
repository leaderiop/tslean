/**
 * T-P5-21 (EL-COMP-009 §7.6): an Effect computation whose port record has data (non-function) fields. The DRT gate
 * takes a required data field's value from the services script (the oracle decodes it, the Node stub binds the same
 * value); an optional field is absent on both sides. Every function here READS a data field, so a run agrees only if
 * both sides see the same value.
 */
import { Context, Effect } from "effect"

export interface GreeterShape {
  readonly prefix: string
  readonly limit: number
  readonly name?: string | undefined
  lookup(id: string): Effect.Effect<string, string>
}
export const Greeter = Context.Service<GreeterShape>("Greeter")

/** A required data field and an operation: the reply joined to the prefix. */
export const greet = (id: string): Effect.Effect<string, string, GreeterShape> =>
  Effect.gen(function* () {
    const g = yield* Greeter
    const word = yield* g.lookup(id)
    return `${g.prefix}:${word}`
  })

/** Only data fields are read: no operation is called, no parameter is taken. */
export const capped = (): Effect.Effect<number, never, GreeterShape> =>
  Effect.gen(function* () {
    const g = yield* Greeter
    return g.limit > 10 ? 10 : g.limit
  })

/** The optional data field: absent on both sides, so the fallback is answered. */
export const nameOr = (fallback: string): Effect.Effect<string, never, GreeterShape> =>
  Effect.gen(function* () {
    const g = yield* Greeter
    return g.name ?? fallback
  })
