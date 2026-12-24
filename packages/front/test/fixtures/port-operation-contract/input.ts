/** T-P6-72 (EL-COMP-007 §9 R-External, EL-COMP-011 §5): a value handed to a port operation. The handler a Layer
 * binds to the port is code whose body is not in the program; its contract (it neither writes nor retains its
 * arguments) is the Layer binding's ASSUMED one, recorded at each call that hands an operand a writable slot
 * (`kept*`). A function value of unknown body that is not a port operation stays uncontracted (`refused*`). */
import { Context, Effect } from "effect"

export interface Query {
  readonly subjectId: string
  tags: string[]
}

export interface StoreShape {
  readonly lookup: (query: Query) => Effect.Effect<number, string>
  readonly count: (subjectId: string, limit: number, resourceId: string | undefined) => Effect.Effect<number, string>
  readonly scaled: (scale: (n: number) => number) => Effect.Effect<number, string>
  readonly page: (limit: number, query: Query) => Effect.Effect<number, string>
}

export const Store = Context.Service<StoreShape>("Store")

export class Ledger extends Context.Service<Ledger, StoreShape>()("Ledger") {
  static readonly lookup = (query: Query) => Ledger.use((l) => l.lookup(query))
}

// 1. A record handed to a port operation: accepted under the recorded port contract.
export const keptRecordToPort = (query: Query): Effect.Effect<number, string, StoreShape> =>
  Effect.gen(function* () {
    const store = yield* Store
    return yield* store.lookup(query)
  })

export const keptAccessorCall = (query: Query): Effect.Effect<number, string, Ledger> =>
  Effect.gen(function* () {
    const n = yield* Ledger.lookup(query)
    return n + 1
  })

export const keptRecordAmongPrimitives = (query: Query): Effect.Effect<number, string, StoreShape> =>
  Effect.gen(function* () {
    const store = yield* Store
    return yield* store.page(10, query)
  })

// 2. Only primitives, an option of one, or a function handed to a port operation: nothing a handler could write,
// nothing assumed.
export const keptPrimitivesToPort = (subjectId: string, limit: number, resourceId: string | undefined): Effect.Effect<number, string, StoreShape> =>
  Effect.gen(function* () {
    const store = yield* Store
    return yield* store.count(subjectId, limit, resourceId)
  })

export const keptFunctionToPort = (): Effect.Effect<number, string, StoreShape> =>
  Effect.gen(function* () {
    const store = yield* Store
    return yield* store.scaled((n) => n * 2)
  })

// 3. A function value of unknown body that is no port operation: uncontracted, still refused.
// Private and never called: nothing is known of `f` (D-30).
const refusedFunctionValue = (query: Query, f: (q: Query) => number): number => f(query)

export const refusedLocalFunctionValue = (query: Query, pick: () => (q: Query) => number): number => {
  const g = pick()
  return g(query)
}

// 4. A port operation that escapes as a value: no port operation call, so no contract; refused like any function value.
export const refusedEscapedOperation = (query: Query): Effect.Effect<number, string, StoreShape> =>
  Effect.gen(function* () {
    const store = yield* Store
    const op = store.lookup
    return yield* op(query)
  })
