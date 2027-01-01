// T-P6-288: each function is named for the one of Effect that Node runs. What the program calls it is the name of another, or a name of its own.
import type { Effect } from "effect"
import * as All from "effect"
import * as Fx from "effect/Effect"
import { fail as succeed, succeed as fail, succeed as sync, map as flatMap, succeed as good, catch as grab, gen as block, void as unit } from "effect/Effect"
import { Computation, fail as succeedAgain, good as syncAgain, map as flatMapAgain, succeed as failAgain } from "./through.ts"
import failByDefault, { default as succeedNamed } from "./default.ts"

type Num = Effect.Effect<number>
export const isFail = (): Effect.Effect<never, number> => succeed(1)
export const isSucceed = (): Num => fail(1)
export const isSucceedOfFunction = (): Effect.Effect<() => number> => sync(() => 1)
export const isMap = (x: Num): Num => flatMap(x, (n) => n + 1)
export const isSucceedOwnName = (): Num => good(1)
export const isCatch = (x: Effect.Effect<number, string>): Num => grab(x, (e) => good(2))
export const isGen = block(function* () { return yield* good(1) })

export const isFailHandedOn = (): Effect.Effect<never, number> => failAgain(1)
export const isSucceedHandedOn = (): Num => succeedAgain(1)
export const isFlatMapHandedOn = (x: Num): Num => flatMapAgain(x, (n) => good(n + 1))
export const isSyncHandedOn = (): Num => syncAgain(() => 1)
export const isFailByDefault = (): Effect.Effect<never, number> => failByDefault(1)
export const isFailByNamedDefault = (): Effect.Effect<never, number> => succeedNamed(1)

export const isSucceedByNamespace = (): Num => Fx.succeed(1)
export const isCatchByNamespace = (x: Effect.Effect<number, string>): Num => Fx.catch(x, (e) => Fx.succeed(2))
export const isSucceedOfAll = (): Num => All.Effect.succeed(1)
export const isSucceedOfRenamed = (): Num => Computation.succeed(1)

// Refused, whatever the program calls the value.
export const isVoid = (): Effect.Effect<void> => unit
export const isVoidByNamespace = (): Effect.Effect<void> => Fx.void
export const isVoidInShorthand = (): { readonly unit: Effect.Effect<void> } => ({ unit })
export const isModule = () => Fx
