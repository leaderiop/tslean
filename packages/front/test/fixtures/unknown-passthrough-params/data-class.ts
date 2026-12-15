// T-P0-46: a tagged data class (EL-COMP-011 §6) with a field typed `unknown` is no plain record: its type is refused.
import * as Data from "effect/Data"

export class Held extends Data.TaggedClass("Held")<{ readonly value: unknown; readonly n: number }> {}

export const heldN = (h: Held): number => h.n
