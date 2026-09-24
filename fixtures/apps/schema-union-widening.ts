/**
 * §93 pilot — INV-PILOT-018 (CCR-EL-068): the third slice of "generic type
 * machinery" (E012) — a `Schema.Union` of `Schema.TaggedStruct` variants,
 * qadi's own `ValueRef` idiom (Matcher.ts): `Schema.Union([SubjectRef,
 * SubjectIdRef, ResourceRef, ActionRef, LiteralRef])`, each a
 * `Schema.TaggedStruct("Tag", {…fields})`. Unlike CCR-EL-066/067 (both
 * scalar/struct WIDENINGS onto shapes this dialect already had), this is a
 * genuinely NEW ELIR capability: a real discriminated union / sum type,
 * lowered to a Lean `inductive` (SUB-R-176/177/178).
 *
 * The dispatch below (`refText`) is a curated if/else-if reformulation of
 * qadi's own `Match.type<ValueRef>().pipe(Match.tag("SubjectRef", …), …)`
 * idiom (Explanation.ts's `refText`) — this dialect doesn't parse the
 * `Match` DSL, but the semantics are identical (exhaustive tag dispatch),
 * only the surface syntax differs. The same "curated reformulation"
 * precedent CCR-EL-064/065 already established for
 * `exceedsJsonDepth`/`getByPath`.
 */
import * as Schema from "effect/Schema"

const SubjectRef = Schema.TaggedStruct("SubjectRef", { path: Schema.String })
const SubjectIdRef = Schema.TaggedStruct("SubjectIdRef", {})
const ResourceRef = Schema.TaggedStruct("ResourceRef", { path: Schema.String })
const ActionRef = Schema.TaggedStruct("ActionRef", {})
const LiteralRef = Schema.TaggedStruct("LiteralRef", { value: Schema.Unknown })

const ValueRef = Schema.Union([SubjectRef, SubjectIdRef, ResourceRef, ActionRef, LiteralRef])
export type ValueRef = typeof ValueRef.Type

/** References a field of the subject's attributes by dot-path. */
export const subject = (path: string): ValueRef => ({ _tag: "SubjectRef", path })
/** References the subject's own identifier. */
export const subjectId = (): ValueRef => ({ _tag: "SubjectIdRef" })
/** References a field of the resource by dot-path. */
export const resource = (path: string): ValueRef => ({ _tag: "ResourceRef", path })
/** References the action the caller is performing. */
export const action = (): ValueRef => ({ _tag: "ActionRef" })
/** A constant value. */
export const literal = (value: unknown): ValueRef => ({ _tag: "LiteralRef", value })

/** Renders a `ValueRef` for an explanation trace (qadi's own `refText` idiom,
 * Explanation.ts) — exhaustive over every variant. */
export const refText = (ref: ValueRef): string => {
  if (ref._tag === "SubjectRef") {
    return `subject.${ref.path}`
  } else if (ref._tag === "SubjectIdRef") {
    return "subject.id"
  } else if (ref._tag === "ResourceRef") {
    return `resource.${ref.path}`
  } else if (ref._tag === "ActionRef") {
    return "action"
  } else {
    return "literal"
  }
}

/** Whether a `ValueRef` is a dot-path reference (subject or resource) —
 * exercises `unionTagIs` composed with plain boolean `||`. */
export const isPathRef = (ref: ValueRef): boolean => ref._tag === "SubjectRef" || ref._tag === "ResourceRef"
