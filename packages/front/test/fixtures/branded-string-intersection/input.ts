// T-P6-71: a nominal brand on a string is its base string.
import * as Brand from "effect/Brand"
import * as Schema from "effect/Schema"

export type SubjectId = string & Brand.Brand<"SubjectId">
export type Tagged = string & Brand.Brand<"A"> & Brand.Brand<"B">

declare const ownBrand: unique symbol
export type OwnId = string & { readonly [ownBrand]: "OwnId" }

const segment = Schema.String.pipe(Schema.brand("Segment"))
export type Segment = typeof segment.Type

export const greet = (subject: SubjectId, segmentName: Segment): string => `${subject} in ${segmentName}`
export const tagLength = (t: Tagged): number => t.length
export const ownText = (o: OwnId): string => o
export const sameSubject = (a: SubjectId, b: SubjectId): boolean => a === b

export interface Holder {
  readonly id: SubjectId
  readonly own: OwnId
}
export const holderId = (h: Holder): string => h.id

// A member that one constituent of an intersection declares, claimed of a string by a type predicate (T-P6-206).
const isScored = (s: string): s is string & { readonly score: number } => s !== ""
export const scoreOf = (s: string): number => (isScored(s) ? s.score : 0)
export const scoreByKey = (s: string): number => (isScored(s) ? s["score"] : 0)
