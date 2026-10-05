// T-FLOW-08 review F1: adapter calls with source arguments whose resolved
// parameter type is a record: a port operation, Tag.use and Tag.useSync.
import { Context, Effect } from "effect"

export interface Len { readonly length: number }
export interface Rule { readonly a: number }

export interface StoreShape { readonly put: (l: Len) => Effect.Effect<number> }
export class Store extends Context.Service<Store, StoreShape>()("app/Store") {}

/** A port operation: the array is handed to `put(l: Len)`. */
export const portOpFlow = (xs: ReadonlyArray<number>) =>
  Effect.gen(function* () {
    const s = yield* Store
    return yield* s.put(xs)
  })
/** Control: a record through the same operation. */
export const portOpRecord = (l: Len) =>
  Effect.gen(function* () {
    const s = yield* Store
    return yield* s.put(l)
  })

export class Arr extends Context.Service<Arr, ReadonlyArray<number>>()("app/Arr") {}
/** Tag.use / Tag.useSync: the service value (an array) is handed to a `Len` parameter. */
export const arrUse = Arr.use((s: Len) => Effect.succeed(s.length))
export const arrUseSync = Arr.useSync((s: Len) => s.length)

export class Rules extends Context.Service<Rules, Rule>()("app/Rules") {}
/** Control: a record service handed to a record parameter. */
export const rulesUse = Rules.use((s: Rule) => Effect.succeed(s.a))
export const rulesUseSync = Rules.useSync((s: Rule) => s.a)
