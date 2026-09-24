import * as Schema from "effect/Schema"
import { SubjectIdSchema } from "./identity-schema.ts"

/**
 * §93 pilot (CCR-EL-080) — three schema-field gaps, all real qadi's own
 * `Errors.ts` idiom, that closed the rest of its class-form tagged-error
 * taxonomy (CCR-EL-073 left them open):
 *
 * - `subjectId: SubjectIdSchema` (SUB-R-189, E012/E044) — a field naming a
 *   CROSS-MODULE string-shaped schema const DIRECTLY (`SubjectIdSchema`
 *   is imported from `./identity-schema.ts`, one hop, the SAME "walk one
 *   import" resolution `resolveReturnType`/`resolveParamType`'s own
 *   synthesis never needed — this is a field-schema lookup, not a type
 *   node). This is what actually blocked `Errors.ts`'s remaining classes:
 *   `SubjectIdSchema`/`ResourceIdSchema` live in `Identity.ts`, a
 *   SEPARATE file, and this dialect resolves everything else per-file —
 *   deliberately ONE hop only, not a general cross-module type system.
 * - `cause: Schema.Defect()` (SUB-R-190, E012) — an arbitrary caught
 *   exception/defect value. Opaque, never-further-inspected, the SAME
 *   CCR-EL-061 `Unknown` axiom `Schema.Record(Schema.String,
 *   Schema.Unknown)` already maps to.
 * - `tags: Schema.Array(Schema.String)` (SUB-R-191, E012) — a field-level
 *   array schema, mirroring `Schema.optional`'s own one-hop inner-type
 *   recursion.
 *
 * `AccessFailure`/`failureSubjectId` are SYNTHETIC demos, not
 * byte-faithful to a specific real qadi function — the same honest
 * disclosure CCR-EL-066/067/068's own fixtures make.
 */

export class AccessFailure extends Schema.TaggedError<AccessFailure>()("AccessFailure", {
  subjectId: SubjectIdSchema,
  reason: Schema.String,
  cause: Schema.Defect(),
  tags: Schema.Array(Schema.String),
}) {}

export const failureSubjectId = (self: AccessFailure): string => self.subjectId
