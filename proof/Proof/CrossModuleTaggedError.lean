/-!
# CrossModuleTaggedError — INV-PILOT-028 (CCR-EL-080, SUB-R-189/190/191)

Three schema-field gaps, all real qadi's own `Errors.ts` idiom, that
closed the rest of its class-form tagged-error taxonomy (CCR-EL-073 left
them open):

- `subjectId: SubjectIdSchema` — a field naming a CROSS-MODULE string-
  shaped schema const DIRECTLY (`SubjectIdSchema` lives in
  `identity-schema.ts`, imported one hop). This is what actually blocked
  `Errors.ts`'s remaining classes — `SubjectIdSchema`/`ResourceIdSchema`
  live in a SEPARATE file (`Identity.ts`), and this dialect resolves
  everything else per-file. Deliberately ONE hop only, not a general
  cross-module type system.
- `cause: Schema.Defect()` — an arbitrary caught exception/defect value,
  opaque, mapping to the SAME CCR-EL-061 `Unknown` axiom
  `Schema.Record(Schema.String, Schema.Unknown)` already uses.
- `tags: Schema.Array(Schema.String)` — a field-level array schema.

`AccessFailure`/`failureSubjectId` are SYNTHETIC demos, not byte-faithful
to a specific real qadi function. Nothing here is recursive, so every
proof is plain `rfl`.
-/

open EL.CrossModuleTaggedError

theorem failureSubjectId_reads_own_field (f : AccessFailure) :
    failureSubjectId f = f.subjectId := rfl

theorem failureSubjectId_concrete :
    failureSubjectId (AccessFailure.mk "s1" "denied" Unknown.witness ["admin"]) = "s1" := rfl
