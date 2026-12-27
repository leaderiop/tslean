// A dictionary that goes through the modelled calls of Effect (T-P6-432, EL-COMP-007 §10). A call that has a model hands on what it is
// given and nothing else: each value from outside keeps its entry through it, and what the program made has none.
import { Context, Effect } from "effect"
type D = Readonly<Record<string, number>>
type Lost = { readonly _tag: "Lost"; readonly tags: D }
type Late = { readonly _tag: "Late" }
const read = (d: D): number => d["x"] ?? 0
const failed = (d: D): Effect.Effect<number, D> => Effect.fail(d)
const lost = (d: D): Effect.Effect<number, Lost | Late> => Effect.fail({ _tag: "Lost", tags: d })
const none = (): Effect.Effect<D, string> => Effect.fail("no")
const hasText = (v: unknown): boolean => typeof v === "object" && v !== null && !Array.isArray(v) && "toString" in v

/* The value from outside gets to the question: by the callback, by the result, by the failure. */
export const bySucceed = (d: D): Effect.Effect<number> => Effect.map(Effect.succeed(d), (r) => r["x"] ?? 0)
export const bySync = (d: D): Effect.Effect<number> => Effect.map(Effect.sync(() => d), (r) => r["x"] ?? 0)
export const byMap = (d: D): Effect.Effect<number> => Effect.map(Effect.map(Effect.succeed(1), () => d), (r) => r["x"] ?? 0)
export const byFlatMap = (d: D): Effect.Effect<number> => Effect.flatMap(Effect.flatMap(Effect.succeed(1), () => Effect.succeed(d)), (r) => Effect.succeed(r["x"] ?? 0))
export const byFail = (d: D): Effect.Effect<number> => Effect.catch(failed(d), (r) => Effect.succeed(r["x"] ?? 0))
export const byCatch = (d: D): Effect.Effect<number> => Effect.map(Effect.catch(none(), () => Effect.succeed(d)), (r) => r["x"] ?? 0)
export const byCatchTag = (d: D): Effect.Effect<number, Late> => Effect.catchTag(lost(d), "Lost", (e) => Effect.succeed(e.tags["x"] ?? 0))
export const byAll = (d: D): Effect.Effect<number> => Effect.map(Effect.all([Effect.succeed(1), Effect.succeed(d)]), (r) => r[1]["x"] ?? 0)
export const byGen = (d: D): Effect.Effect<number> => Effect.gen(function* () { const r = yield* Effect.succeed(d); return r["x"] ?? 0 })
export const byGenResult = (d: D): Effect.Effect<number> => Effect.map(Effect.gen(function* () { yield* Effect.succeed(1); return d }), (r) => r["x"] ?? 0)
export const byGenFailure = (d: D): Effect.Effect<number> => Effect.catch(Effect.gen(function* () { yield* Effect.fail(d); return 1 }), (r) => Effect.succeed(r["x"] ?? 0))
export const byMapFailure = (d: D): Effect.Effect<number> => Effect.catch(Effect.map(Effect.fail(d), () => 1), (r) => Effect.succeed(r["x"] ?? 0))
export const byParameter = (e: Effect.Effect<D>): Effect.Effect<number> => Effect.map(e, (r) => r["x"] ?? 0)
export const byParameterFailure = (e: Effect.Effect<number, D>): Effect.Effect<number> => Effect.catch(e, (r) => Effect.succeed(r["x"] ?? 0))
export const byYield = (e: Effect.Effect<D>): Effect.Effect<number> => Effect.gen(function* () { const r = yield* e; return r["x"] ?? 0 })
export const byNamed = (d: D): Effect.Effect<number> => Effect.map(Effect.succeed(d), read)
export const byHeld = (f: (n: number) => D): Effect.Effect<number> => Effect.map(Effect.map(Effect.succeed(1), f), (r) => r["x"] ?? 0)
export const byOption = (d: D): Effect.Effect<number> => Effect.map(Effect.option(Effect.succeed(d)), (o) => (o._tag === "Some" ? (o.value["x"] ?? 0) : 0))
export const byResult = (d: D): Effect.Effect<number> => Effect.map(Effect.result(Effect.succeed(d)), (o) => (o._tag === "Success" ? (o.success["x"] ?? 0) : 0))
export const askedText = (d: D): Effect.Effect<boolean> => Effect.map(Effect.succeed(d), (r) => hasText(r))

/* What the program is given by a port comes from outside. */
interface Shape { readonly tags: (n: number) => Effect.Effect<D> }
export class Port extends Context.Service<Port, Shape>()("t/Port") {}
export const byPort = (n: number): Effect.Effect<number, never, Port> => Effect.map(Port.use((s) => s.tags(n)), (r) => r["x"] ?? 0)
export const byPortYield = (n: number): Effect.Effect<number, never, Port> => Effect.gen(function* () { const s = yield* Port; const r = yield* s.tags(n); return r["x"] ?? 0 })
interface Held { readonly tags: D }
export class Table extends Context.Service<Table, Held>()("t/Table") {}
export const byPortValue = (n: number): Effect.Effect<number, never, Table> => Effect.gen(function* () { const s = yield* Table; return n + (s.tags["x"] ?? 0) })

/* Nothing from outside gets to a question. */
export const madeSucceed = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed<D>({ y: n }), (r) => r["x"] ?? 0)
export const madeSync = (n: number): Effect.Effect<number> => Effect.map(Effect.sync((): D => ({ y: n })), (r) => r["x"] ?? 0)
export const madeFail = (n: number): Effect.Effect<number> => Effect.catch(failed({ y: n }), (r) => Effect.succeed(r["x"] ?? 0))
export const madeGen = (n: number): Effect.Effect<number> => Effect.gen(function* () { const r = yield* Effect.succeed<D>({ y: n }); return r["x"] ?? 0 })
export const numbers = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => x + 1)
export const handedOn = (d: D): Effect.Effect<D> => Effect.succeed(d)

/* An object without a prototype that the program makes, asked through a call of Effect: refused, as without one (T-P6-423). */
const every = (_n: number): string => "a"
export const groupsGiven = (xs: readonly number[]): Effect.Effect<boolean> => Effect.map(Effect.succeed(Object.groupBy(xs, every)), (v) => hasText(v))
export const groupsYielded = (xs: readonly number[]): Effect.Effect<boolean> => Effect.gen(function* () { const v = yield* Effect.sync(() => Object.groupBy(xs, every)); return hasText(v) })
export const groupsFailed = (xs: readonly number[]): Effect.Effect<boolean> =>
  Effect.catch(Effect.gen(function* () { yield* Effect.fail(Object.groupBy(xs, every)); return true }), (v) => Effect.succeed(hasText(v)))

/* No model: refused. */
export const byTap = (d: D): Effect.Effect<D> => Effect.tap(Effect.succeed(d), (r) => Effect.succeed(r["x"] ?? 0))
export const byZip = (d: D): Effect.Effect<number> => Effect.map(Effect.zip(Effect.succeed(1), Effect.succeed(d)), (r) => r[1]["x"] ?? 0)
export const byForEach = (ds: readonly D[]): Effect.Effect<readonly number[]> => Effect.forEach(ds, (r) => Effect.succeed(r["x"] ?? 0))
