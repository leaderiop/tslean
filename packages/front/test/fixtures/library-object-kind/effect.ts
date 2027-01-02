// T-P6-846: an `Effect` that a caller gives. `yield*` and the functions of `Effect` run it, and each reads other members of it.
import { Context, Effect, Option } from "effect"
type E = Effect.Effect<number>
export const asked = (e: E): E => Effect.gen(function* () { return yield* e })
export const askedOfField = (e: E): E => askedHeld({ e })
const askedHeld = (r: { readonly e: E }): E => Effect.gen(function* () { return yield* r.e })
export const askedOfCall = (e: E): E => Effect.gen(function* () { return yield* back(e) })
const back = (e: E): E => e
export const mapped = (e: E): E => Effect.map(e, (n) => n)
export const chained = (e: E): E => Effect.flatMap(e, (n) => Effect.succeed(n))
export const given = (e: E): E => Effect.flatMap(Effect.succeed(0), () => e)
export const givenByFunction = (f: (n: number) => E): E => Effect.flatMap(Effect.succeed(0), f)
export const caught = (e: E): E => Effect.catch(e, () => Effect.succeed(0))
export const both = (e: E) => Effect.all([made(0), e])
export const eitherWay = (b: boolean, e: E): E => Effect.map(b ? e : made(0), (n) => n)
/** The `Effect` of `Effect.map` is one of the library: the entry is at the call that gets `e`. */
export const yieldsMapped = (e: E): E => Effect.gen(function* () { return yield* Effect.map(e, (n) => n) })
export const givenSometimes = (e: E): E => Effect.flatMap(made(0), (n) => { if (n > 0) return made(1); return e })
export const ofList = (es: readonly E[]): E => Effect.map(es.reduce((first) => first), (n) => n)
type Gives = (n: number) => E
export const givenByAlias = (f: Gives): E => Effect.flatMap(made(0), f)
export const keeps = (e: E): E => e
export const holds = (e: E): Effect.Effect<E> => Effect.succeed(e)
export const ownMapped = (f: (n: number) => number): E => Effect.map(made(1), f)
export const ownOfOption = (o: Option.Option<number>): Effect.Effect<Option.Option<number>> => Effect.map(made(1), () => o)
export const ownChained = (n: number): E => Effect.flatMap(made(n), made)
export const ownEffect = (): E => Effect.gen(function* () { const n = yield* Effect.succeed(1); return n + (yield* made(2)) })
const made = (n: number): E => Effect.succeed(n)

/** A service is an `Effect` too, and its class stands in the program. */
export class Port extends Context.Service<Port, { readonly n: number }>()("Port") {}
interface ClockShape { readonly at: (n: number) => Effect.Effect<number> }
export class Clock extends Context.Service<Clock, ClockShape>()("Clock") {}
export const ofOperation = (): Effect.Effect<number, never, Clock> => Clock.use((c) => c.at(1))
export const askedService = (): Effect.Effect<number, never, Port> => Effect.gen(function* () { const p = yield* Port; return p.n })
