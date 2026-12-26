/** T-P6-243: a record made inside an Effect, with a text claimed to be its tag. */
import { Effect } from "effect"
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "B"; readonly v: number }
const tagOf = (u: U): string => u._tag
export function yielded(t: string): Effect.Effect<string> { return Effect.gen(function* () { const k = yield* Effect.succeed(t as "A"); const a: A = { _tag: k, v: 1 }; return tagOf(a) }) }
export function mapped(t: string): Effect.Effect<string> { return Effect.map(Effect.succeed(t as "A"), (_tag) => tagOf({ _tag, v: 1 })) }
