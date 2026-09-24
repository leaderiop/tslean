/**
 * §93 pilot — INV-PILOT-019 (CCR-EL-069): the "hand-written discriminated
 * union" slice of "generic type machinery" (E011) — a type alias union of
 * INLINE `{ _tag: "…"; …fields }` members, qadi's own `Matcher` idiom
 * (Matcher.ts): "the `Matcher` type is hand-written first — recursive
 * types need a named declaration to close the `Schema.suspend` loop — and
 * the `Schema.TaggedStruct` variants below are then built and type-asserted
 * against it" (Matcher.ts's own doc comment). This is a SEPARATE
 * registration front door from SUB-R-176's `typeof X.Type` widening
 * (CCR-EL-068's `ValueRef`) — `unionTagIs`/`unionUnwrap`/`unionCons` are
 * shape-agnostic once a union is registered either way, as demonstrated
 * here: `ValueRef` extracts via SUB-R-176 (Schema.Union-backed), `Matcher`
 * via this round's new SUB-R-179 (hand-written), and `Matcher` itself
 * embeds `ValueRef`.
 *
 * SELF-RECURSIVE: `FieldMatch`/`SomeMatch`/`EveryMatch` each embed another
 * `Matcher` — the first self-recursive union this dialect extracts (a Lean
 * `inductive` with a recursive constructor, unlike `ValueRef`'s flat
 * variants).
 *
 * `matcherDepth` (CCR-EL-071) closes the follow-up this fixture's own
 * CCR-EL-069 doc comment named: a genuine recursive WALK over `Matcher` —
 * a curated if/else-if reformulation of real qadi's own `evaluateMatcher`/
 * `referencesAction` idiom (Matcher.ts, `switch (self._tag) { case
 * "FieldMatch": return isObject(value) && evaluateMatcher(self.matcher,
 * …) }`). Tag-dispatched self-recursion over a union's OWN direct
 * constructor field, not a structure's self-referential LIST field
 * (CCR-EL-055) or the JSON domain's `arr`/`obj` fan-out (CCR-EL-064) — the
 * simplest recursion shape this dialect has: `matcher` is literally one of
 * `FieldMatch`'s own constructor arguments, one structurally smaller piece
 * of the SAME inductive, so a single generic tactic (`cases m <;>
 * simp_all <;> omega`, spiked and verified against the real compiler
 * first) discharges the termination obligation uniformly, no `.attach`/
 * `sizeOf_lt_of_mem` apparatus needed.
 */
import * as Schema from "effect/Schema"

const SubjectRef = Schema.TaggedStruct("SubjectRef", { path: Schema.String })
const SubjectIdRef = Schema.TaggedStruct("SubjectIdRef", {})
const ResourceRef = Schema.TaggedStruct("ResourceRef", { path: Schema.String })
const ActionRef = Schema.TaggedStruct("ActionRef", {})
const LiteralRef = Schema.TaggedStruct("LiteralRef", { value: Schema.Unknown })

const ValueRef = Schema.Union([SubjectRef, SubjectIdRef, ResourceRef, ActionRef, LiteralRef])
export type ValueRef = typeof ValueRef.Type

export type Matcher =
  | { readonly _tag: "Eq"; readonly ref: ValueRef }
  | { readonly _tag: "Neq"; readonly ref: ValueRef }
  | { readonly _tag: "Exists" }
  | { readonly _tag: "Gte"; readonly value: number }
  | { readonly _tag: "Lt"; readonly value: number }
  | { readonly _tag: "FieldMatch"; readonly field: string; readonly matcher: Matcher }
  | { readonly _tag: "SomeMatch"; readonly matcher: Matcher }
  | { readonly _tag: "EveryMatch"; readonly matcher: Matcher }

export const eq = (ref: ValueRef): Matcher => ({ _tag: "Eq", ref })
export const neq = (ref: ValueRef): Matcher => ({ _tag: "Neq", ref })
export const exists = (): Matcher => ({ _tag: "Exists" })
export const gte = (value: number): Matcher => ({ _tag: "Gte", value })
export const lt = (value: number): Matcher => ({ _tag: "Lt", value })
export const fieldMatch = (field: string, matcher: Matcher): Matcher => ({ _tag: "FieldMatch", field, matcher })
export const someMatch = (matcher: Matcher): Matcher => ({ _tag: "SomeMatch", matcher })
export const everyMatch = (matcher: Matcher): Matcher => ({ _tag: "EveryMatch", matcher })

/** True for a matcher with no nested matcher of its own (qadi's own
 * "leaf"/"composite" split, Matcher.ts's doc comment on `Eq` et al. vs.
 * `FieldMatch`/`SomeMatch`/`EveryMatch`/`Size`). Non-recursive: reads only
 * the matcher's OWN tag, never its nested `matcher` field. */
export const isLeafMatcher = (m: Matcher): boolean => {
  if (m._tag === "FieldMatch") {
    return false
  } else if (m._tag === "SomeMatch") {
    return false
  } else if (m._tag === "EveryMatch") {
    return false
  } else {
    return true
  }
}

/** The field name a `FieldMatch` projects into, or `""` for anything else
 * — exercises `unionUnwrap` on a self-recursive union's own non-recursive
 * field. */
export const fieldMatchField = (m: Matcher): string => {
  if (m._tag === "FieldMatch") {
    return m.field
  } else {
    return ""
  }
}

/** How many `FieldMatch`/`SomeMatch`/`EveryMatch` layers wrap the
 * innermost leaf matcher — `0` for a leaf itself. Recursive: exercises
 * SUB-R-176/177's `unionTagIs`/`unionUnwrap` feeding a genuine self-call
 * on the unwrapped nested `Matcher`. */
export const matcherDepth = (m: Matcher): number => {
  if (m._tag === "FieldMatch") {
    return 1 + matcherDepth(m.matcher)
  } else if (m._tag === "SomeMatch") {
    return 1 + matcherDepth(m.matcher)
  } else if (m._tag === "EveryMatch") {
    return 1 + matcherDepth(m.matcher)
  } else {
    return 0
  }
}

/** A short label per tag (CCR-EL-072) — exhaustive `switch`, NO `default`
 * clause (SUB-R-180's own exhaustiveness path: this dialect verifies all 8
 * `Matcher` variants are covered structurally, the same guarantee
 * TypeScript's own return-type check gives real qadi's `evaluateMatcher`). */
export const matcherKind = (m: Matcher): string => {
  switch (m._tag) {
    case "Eq":
      return "eq"
    case "Neq":
      return "neq"
    case "Exists":
      return "exists"
    case "Gte":
      return "gte"
    case "Lt":
      return "lt"
    case "FieldMatch":
      return "field"
    case "SomeMatch":
      return "some"
    case "EveryMatch":
      return "every"
  }
}

/** A short label per tag (CCR-EL-072) — a curated reformulation of real
 * qadi's own `resolveRef` idiom (Matcher.ts): every real `ValueRef` tag
 * named explicitly, plus a `default` clause carrying the SAME "TypeScript
 * exhaustiveness check" idiom real qadi writes (`const exhaustive: never =
 * …; void exhaustive; return …`) — compile-time-only, dropped rather than
 * extracted (SUB-R-180). */
export const valueRefKind = (v: ValueRef): string => {
  switch (v._tag) {
    case "SubjectRef":
      return "subject"
    case "SubjectIdRef":
      return "subjectId"
    case "ResourceRef":
      return "resource"
    case "ActionRef":
      return "action"
    case "LiteralRef":
      return "literal"
    default: {
      const exhaustive: never = v as never
      void exhaustive
      return "unknown"
    }
  }
}
