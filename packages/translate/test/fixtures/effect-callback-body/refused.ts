import { Effect } from "effect"

/** T-P6-343: the functions handed to a row of `Effect` that stay refused, each alone. */

const succeedWith = (k: number) => (x: number): number => x + k

/** A `throw` in a callback is a defect, never a typed failure. */
export const throws = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => { if (x > 1) throw new Error("large"); return x })
export const tries = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => { try { return x } catch { return 0 } })
/** Nothing says what such a function throws. */
export const parameter = (n: number, f: (x: number) => number): Effect.Effect<number> => Effect.map(Effect.succeed(n), f)
export const made = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), succeedWith(2))
/** Effect calls a function of `length` 1 with its fiber too: `y` is no 60, and `r` is not empty. */
export const fiberDefault = (n: number): Effect.Effect<string> => Effect.flatMap(Effect.succeed(n), (x, y = 60) => Effect.succeed(`${x}${typeof y}`))
export const fiberRest = (n: number): Effect.Effect<number> => Effect.flatMap(Effect.succeed(n), (x, ...r: readonly number[]) => Effect.succeed(x + r.length))
const two = (x: number, y = 60): Effect.Effect<number> => Effect.succeed(x + y)
export const fiberName = (n: number): Effect.Effect<number> => Effect.flatMap(Effect.succeed(n), two)
/** The record may have a `z` that is no number: of a function by its name nothing says that it has none, and the front end refuses it (T-P6-342). */
interface P { readonly a: number; readonly b: number }
interface O { readonly a: number; readonly z?: number }
const pair = (x: number): P => ({ a: x, b: 1 })
export const gains = (n: number): Effect.Effect<O> => Effect.map<number, never, never, O>(Effect.succeed(n), pair)
/** What the computation of the callback succeeds with is at no flow site, and lacks the `z`. */
export const gainsRun = (n: number): Effect.Effect<O> => Effect.flatMap<number, never, never, O, never, never>(Effect.succeed(n), (x) => Effect.succeed<P>({ a: x, b: 1 }))
/** A type predicate says another type of the function than it is declared with. */
const either = (x: number): number | string => (x > 1 ? "s" : x)
const givesText = (f: (x: number) => number | string): f is (x: number) => string => f(5) === "s"
export const claimed = (n: number): Effect.Effect<string> => givesText(either) ? Effect.map(Effect.succeed(n), either) : Effect.succeed("-")
export const kept = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => { return x + 1 })
