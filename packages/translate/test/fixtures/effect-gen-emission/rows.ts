/** T-P5-03b (EL-COMP-011 §4, §5, §7): the rows `catch` (and its *orElse* spelling `() => snd`), `catchTag`, `result`,
 * `option`, `all`, `sync` over arithmetic, and the port read outside `yield*` (`Tag.use`, `Tag.useSync`): twins of the
 * canonical rows of `packages/front/test/fixtures/effect-adapter/rows.ts`, over an effect parameter `ea` (an Effect
 * value holds no writable slot, so handing it to a row is no R-External hand-off). The test builds the same `ea` in Node
 * and in Lean (a success, a `Missing` or `Broken` failure, a defect), runs each row with `Effect.runSyncExit` and in the
 * real Lean compiler, and compares. */
import { Context, Effect } from "effect"

export interface Missing {
  readonly _tag: "Missing"
  readonly key: number
}

export interface Broken {
  readonly _tag: "Broken"
  readonly code: number
}

export type Fault = Missing | Broken

/** `rows.ts#catchRow`: the handler fails again with the tag (a `never` success, mapped by `Empty.elim`). */
export function catchRow(ea: Effect.Effect<number, Fault>): Effect.Effect<number, string> {
  return Effect.catch(ea, (e) => Effect.fail(e._tag))
}

/** `rows.ts#orElseRow`: `Effect.catch(fst, () => snd)`, the handler ignores the failure. */
export function orElseRow(fst: Effect.Effect<number, Fault>, snd: Effect.Effect<number>): Effect.Effect<number> {
  return Effect.catch(fst, () => snd)
}

/** `rows.ts#catchTagRow`: the `Missing` failures recover, the `Broken` ones fail again as themselves. */
export function catchTagRow(ea: Effect.Effect<number, Fault>): Effect.Effect<number, Fault> {
  return Effect.catchTag(ea, "Missing", () => Effect.succeed(0))
}

/** `rows.ts#flatMapRow` whose callback fails (a `never` success, mapped by `Empty.elim`). */
export function flatMapFail(ea: Effect.Effect<number, string>): Effect.Effect<number, string> {
  return Effect.flatMap(ea, (n) => Effect.fail(n > 3 ? "big" : "small"))
}

/** The same, the failing effect a parameter of the union error type. */
export function flatMapInto(ea: Effect.Effect<number, Fault>, fb: Effect.Effect<never, Fault>): Effect.Effect<number, Fault> {
  return Effect.flatMap(ea, () => fb)
}

export function resultRow(ea: Effect.Effect<number, Fault>) {
  return Effect.result(ea)
}

export function optionRow(ea: Effect.Effect<number, Fault>) {
  return Effect.option(ea)
}

/** `rows.ts#allRow`, two members of one type: left to right, the first failure short-circuits. */
export function allRow(a: Effect.Effect<number, Fault>, b: Effect.Effect<number, Fault>): Effect.Effect<[number, number], Fault> {
  return Effect.all([a, b])
}

/** `rows.ts#syncRow`: a thunk that does arithmetic (a model-only failure), no call that throws. */
export function syncRow(n: number): Effect.Effect<number> {
  return Effect.sync(() => n + 1)
}

/** A `never` value handed to an Effect row: it holds no writable slot (R-External, `external.ts#holdsWritable`). */
export function neverHanded(n: number): Effect.Effect<number, string> {
  return Effect.gen(function* () {
    if (n >= 0) return n
    return yield* Effect.succeed(yield* Effect.fail("negative"))
  })
}

export interface Rates {
  readonly rate: number
}

export const RatesTag = Context.Service<Rates>("app/Rates")

/** The port read outside `yield*`: `Tag.useSync(f)` (a `map` of the read) and `Tag.use(f)` (a `flatMap`). */
export function scaled(n: number): Effect.Effect<number, never, Rates> {
  return RatesTag.useSync((r) => r.rate * n)
}

export function shifted(n: number): Effect.Effect<number, never, Rates> {
  return RatesTag.use((r) => Effect.succeed(r.rate + n))
}
