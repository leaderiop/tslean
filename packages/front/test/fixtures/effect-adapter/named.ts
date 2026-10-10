/** A NAMED import of an Effect function (`import { succeed } from "effect/Effect"`), not the namespace: the call must lower as
 * the same `libCall` of `pkg:effect/Effect#succeed` as `Effect.succeed(1)` (T-CHK-13, T-CHK-05 reviewer gap 1). */
import { succeed } from "effect/Effect"
import type { Effect } from "effect/Effect"

export const namedSucceed = (): Effect<number> => succeed(1)
