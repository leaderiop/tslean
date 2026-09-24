import * as Data from "effect/Data"
import * as Schema from "effect/Schema"

/**
 * §93 pilot (CCR-EL-073/074/075) — class-form TAGGED DATA (as opposed to
 * CCR-EL-057's class-form SERVICE), the NAMED-member sibling of SUB-R-179's
 * inline `TypeLiteral` union front door, `X["_tag"]` indexed-access
 * widening (SUB-R-182), and the UNTAGGED bare-data-wrapper class shape
 * (SUB-R-183).
 *
 * Real qadi's own idiom, byte-faithful down to the field name that
 * surfaced a real emitter bug this fixture exists to pin: `Errors.ts`
 * declares its ENTIRE error taxonomy this way —
 * `class X extends Schema.TaggedError<X>()("Tag", {…})` /
 * `Data.TaggedError("Tag")<{…}>` (0/22 of that module extracted before this
 * round) — and `Decision.ts`'s `Allow`/`Deny` are
 * `Data.TaggedClass("Tag")<{…}>`, unioned as `type Decision = Allow | Deny`.
 * `EvaluationError`/`QadiError` (Errors.ts) are the SAME named-union idiom,
 * one union flattening another (`QadiError = EvaluationError | …`).
 *
 * `MissingResource`'s own field is named `attribute` — real qadi's actual
 * name (Errors.ts) — which turned out to collide with Lean 4's `attribute`
 * COMMAND keyword. Every struct/union FIELD name (declaration, object-
 * literal construction, and property-read alike) was unescaped before this
 * round: `leanId` was already applied to every function/parameter/local
 * name but never to a field name, so this is the first fixture to exercise
 * it — verified against the real `lean` binary (a bare `attribute : String`
 * inside `structure … where` fails to parse; `attribute_` compiles).
 */

export class MissingResource extends Schema.TaggedError<MissingResource>()("MissingResource", {
  attribute: Schema.String,
}) {}

export class CircularRoleInheritance extends Data.TaggedError(
  "CircularRoleInheritance",
)<{
  readonly roleName: string
  readonly cycle: ReadonlyArray<string>
}> {}

export class InvalidBoundedPermits extends Data.TaggedError("InvalidBoundedPermits")<{
  readonly permits: number
}> {}

/** SUB-R-181: a union of NAMED same-module tagged-data classes. */
export type EvaluationError = MissingResource | CircularRoleInheritance

/** SUB-R-181: a union flattening an EARLIER same-module union alias
 * (`EvaluationError`) alongside a further named member — qadi's own
 * `QadiError = EvaluationError | PolicyNotTranslatable | …` idiom. */
export type QadiError = EvaluationError | InvalidBoundedPermits

/** Reads a STANDALONE (non-union) tagged-data class's own field — qadi's
 * own `toAccessDeniedPublic(self: AccessDenied)` idiom (Errors.ts). */
export const missingAttribute = (self: MissingResource): string => self.attribute

/** CCR-EL-072's switch-dispatch support, now over a NAMED (rather than
 * inline) tagged union — qadi's own `errorCode` idiom (Errors.ts), reduced
 * from its real `ERROR_CODES` record lookup (E043, out of scope) to an
 * equivalent switch. */
export const errorCode = (self: QadiError): string => {
  switch (self._tag) {
    case "MissingResource":
      return "ACL001"
    case "CircularRoleInheritance":
      return "ACL002"
    case "InvalidBoundedPermits":
      return "ACL003"
  }
}

export class Allow extends Data.TaggedClass("Allow")<{
  readonly subjectId: string
  readonly durationMillis: number
}> {}

export class Deny extends Data.TaggedClass("Deny")<{
  readonly subjectId: string
  readonly reason: string
}> {}

/** SUB-R-181: `Decision.ts`'s own `Decision = Allow | Deny` idiom —
 * `Data.TaggedClass`, not `Data.TaggedError`, same recognizer either way. */
export type Decision = Allow | Deny

/** The union-tag-equality dispatch style (SUB-R-176/177/178's
 * `unionTagIs`), as opposed to `errorCode`'s switch — both front doors onto
 * the SAME shape-agnostic machinery. */
export const isAllow = (self: Decision): boolean => self._tag === "Allow"

/** CCR-EL-074 (SUB-R-182, E014): qadi's own `Trace.policyTag:
 * Policy["_tag"]` idiom (Decision.ts) — `X["_tag"]` widens to `String`
 * UNCONDITIONALLY, without resolving `X` at all: true by construction for
 * ANY TypeScript discriminated union, regardless of which one. This is
 * what real qadi actually needs it for: `Policy` there is imported from a
 * SEPARATE file, so this per-file dialect could never resolve it the way
 * it resolves a same-module union's own variant tags — the `_tag`-only
 * widening sidesteps that entirely. Landing this also fixed a real, latent
 * bug: `Allow`/`Deny` (above) already "extracted" successfully even before
 * this round, despite their real qadi counterparts embedding a `trace:
 * Trace` field whose own `Trace` interface refused (E014) — the census
 * never compiles Lean, so it couldn't see that the emitted `Allow`/`Deny`
 * would have referenced an undefined `Trace` type. */
export interface Trace {
  readonly policyTag: Decision["_tag"]
  readonly label: string
}

export const traceLabel = (self: Trace): string => self.label

export const tracePolicyTag = (self: Trace): string => self.policyTag

/** CCR-EL-075 (E044 bare-data-wrapper slice): qadi's own
 * `DecisionHistory.ts`/`RelationshipResolver.ts` `ActedEvent`/
 * `RelationshipEdge` idiom — `class X extends Data.Class<Input> {}`, the
 * UNTAGGED sibling of `Allow`/`Deny` above: no call at all (`Data.Class` is
 * a generic base, never invoked) and no `_tag` — `X` copies `Input`'s own
 * fields verbatim. */
export interface StampInput {
  readonly subjectId: string
  readonly event: string
}

export class Stamp extends Data.Class<StampInput> {}

export const stampSubjectId = (self: Stamp): string => self.subjectId
