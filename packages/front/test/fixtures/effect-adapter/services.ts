/** Context.Service ports (EL-COMP-011 §5, T-P5-02): the const and the class
 * form, a port read (`yield* Tag`), port operations, a static accessor, and
 * `Tag.use` / `Tag.useSync`. */
import { Context, Effect } from "effect"

export interface Clock {
  readonly now: () => Effect.Effect<number>
  readonly label: string
}

export const ClockTag = Context.Service<Clock>("app/Clock")

export interface StoreShape {
  readonly get: (key: string) => Effect.Effect<number, string>
}

export class Store extends Context.Service<Store, StoreShape>()("app/Store") {
  static readonly get = (key: string) => Store.use((s) => s.get(key))
}

export const readClock = (): Effect.Effect<number, never, Clock> =>
  Effect.gen(function* () {
    const clock = yield* ClockTag
    return yield* clock.now()
  })

export const readStore = (key: string): Effect.Effect<number, string, Store> =>
  Effect.gen(function* () {
    return yield* Store.get(key)
  })

export const clockLabel = (): Effect.Effect<string, never, Clock> => ClockTag.useSync((clock) => clock.label)

export const storeViaUse = (key: string): Effect.Effect<number, string, Store> => Store.use((s) => s.get(key))

export const both = (key: string): Effect.Effect<number, string, Clock | Store> =>
  Effect.gen(function* () {
    const clock = yield* ClockTag
    const t = yield* clock.now()
    const v = yield* Store.get(key)
    return t + v
  })
