/** T-P6-353: the same for a function that gives an Effect computation. */
import { Effect } from "effect"

type E = (n: number) => Effect.Effect<number>
const computed: E | undefined = (n) => Effect.succeed(n + 1)
export function run(n: number): Effect.Effect<number> { return computed === undefined ? Effect.succeed(0) : computed(n) }
