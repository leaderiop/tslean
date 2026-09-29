/** Tagged data classes (EL-COMP-011 §6, T-P5-02): each maps as the record of
 * its declared data fields plus `_tag`; a union of them is a `_tag` union. */
import * as Data from "effect/Data"
import * as Schema from "effect/Schema"

export class NotFound extends Data.TaggedError("NotFound")<{ readonly id: string }> {}

export class Invalid extends Data.TaggedError("Invalid")<{ readonly reason: string; readonly code: number }> {}

export type AppError = NotFound | Invalid

export class Granted extends Data.TaggedClass("Granted")<{ readonly subject: string }> {}

export class Refused extends Data.TaggedClass("Refused")<{ readonly subject: string; readonly why: string }> {}

export type Verdict = Granted | Refused

export class Pair extends Data.Class<{ readonly left: string; readonly right: number }> {}

/** No type argument: the fields default to `{}`, the record is `_tag` alone. */
export class Empty extends Data.TaggedError("Empty") {}

export const emptyTag = (e: Empty): string => e._tag

export class Missing extends Schema.TaggedError<Missing>()("Missing", { name: Schema.String }) {}

/** A union flattening another union alias: `A | (B | C)` is `A | B | C`. */
export type AnyFailure = AppError | Missing

export const errorKey = (e: AnyFailure): string => {
  switch (e._tag) {
    case "NotFound":
      return e.id
    case "Invalid":
      return e.reason
    case "Missing":
      return e.name
  }
}

export const isGranted = (v: Verdict): boolean => v._tag === "Granted"

export const pairLeft = (p: Pair): string => p.left

export const invalidCode = (e: Invalid): number => e.code
