// T-P6-288: the other modules of Effect, and the program's own functions with names of Effect's.
import type { Effect } from "effect"
import * as All from "effect"
import { Service as Tag } from "effect/Context"
import { Class as Tagged, TaggedClass as TaggedError, TaggedError as TaggedClass } from "effect/Data"
import { Number as Num, TaggedError as Failure } from "effect/Schema"
import { some } from "./through.ts"
import flatten = All.Effect.fail

export class OfClass extends TaggedError("OfClass")<{ readonly n: number }> {}
export class OfError extends TaggedClass("OfError")<{ readonly n: number }> {}
export class Plain extends Tagged<{ readonly n: number }> {}
export class OfSchema extends Failure<OfSchema>()("OfSchema", { n: Num }) {}
export const readPlain = (x: Plain): number => x.n
interface Db { readonly one: () => Effect.Effect<number> }
export const Port = Tag<Db>("Port")
export const isSome = () => some(1)

const succeed = (n: number): number => n + 1
export const own = (): number => succeed(1)
export const isFailByImportEquals = (): Effect.Effect<never, number> => flatten(1)
