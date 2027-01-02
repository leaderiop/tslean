import { Effect } from "effect"
import * as p from "./index.ts"
/** An Effect that is given the iterator of another one: no cast. */
const odd: Effect.Effect<number> = Object.defineProperty(Effect.succeed(1), Symbol.iterator, { value: () => Effect.succeed(7)[Symbol.iterator]() })
console.log("same:", Effect.runSync(p.yielded(odd)) === Effect.runSync(p.mapped(odd)), Effect.runSync(p.yielded(odd)), Effect.runSync(p.mapped(odd)))
/** One with a `value` of its own. */
const other: Effect.Effect<number> = Object.defineProperty(Effect.succeed(1), "value", { value: 7 })
console.log("same_kept:", Effect.runSync(p.mapped(other)) === Effect.runSync(p.kept(other)), Effect.runSync(p.mapped(other)), Effect.runSync(p.kept(other)))
