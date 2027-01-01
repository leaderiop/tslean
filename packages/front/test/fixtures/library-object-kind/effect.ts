// T-P6-846: an `Effect` that a caller gives. `yield*` asks it for its iterator, and nothing else of `effect` does.
import { Context, Effect } from "effect"
type E = Effect.Effect<number>
export const asked = (e: E): E => Effect.gen(function* () { return yield* e })
export const askedOfField = (e: E): E => askedHeld({ e })
const askedHeld = (r: { readonly e: E }): E => Effect.gen(function* () { return yield* r.e })
export const askedOfCall = (e: E): E => Effect.gen(function* () { return yield* back(e) })
const back = (e: E): E => e
export const notAsked = (e: E): E => Effect.map(e, (n) => n)
export const ownEffect = (): E => Effect.gen(function* () { const n = yield* Effect.succeed(1); return n + (yield* made(2)) })
const made = (n: number): E => Effect.succeed(n)

/** `yield*` of a service asks no `Effect`: the service is no value from outside. */
export class Port extends Context.Service<Port, { readonly n: number }>()("Port") {}
export const askedService = (): Effect.Effect<number, never, Port> => Effect.gen(function* () { const p = yield* Port; return p.n })
