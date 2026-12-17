import TsLean
import TsLeanCorpus.Apps.SchemaUnionWidening

/-!
# SchemaUnionWidening — proofs over the GENERATED corpus (T-P5-04d)

Theorems about the emitted `TsLeanCorpus.Apps.SchemaUnionWidening.{subject, subjectId, resource, action, literal,
refText, isPathRef}` (INV-PILOT-018, CCR-EL-068, SUB-R-176/177/178; fixtures/apps/schema-union-widening.ts).

## What is emitted (read first)

* The `Schema.Union` of five `Schema.TaggedStruct` variants (`ValueRef`) is the TSIR tagged union
  `UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRef-452eca6cd728` (tag `_tag`), Lean
  `Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728`, one constructor per variant
  (T-P0-29), each holding the canonical record shape of its fields (`Shape_path_447c30cb`, `Shape_empty_e3b0c442`,
  `Shape_value_b0489c83` whose `value` is the `unknown` carrier `TsLean.Unknown`, H-14).
* The five constructors are nullary or unary `JsResult ε` programs that return one variant; `refText` is the source's
  if/else-if chain over `tsTag ref == "…"` (each narrowed branch reads the variant through `tsAs_<Tag>`, whose `none`
  arm is the model fault `unsupported`, unreachable after the tag test); `isPathRef` is `||` of two tag tests.
* No external and no callback, so no external hypothesis is used. Every proof is `rfl`.

## Divergences from the legacy theorems (`proof/Proof/SchemaUnionWidening.lean`)

* D1 (result monad): the legacy constructors and `refText`/`isPathRef` were total pure Lean functions over a
  hand-written `inductive`; the emitted ones return `JsResult ε _`. The legacy `refText (subject p) = s` is stated as
  `(subject p >>= refText) = pure s`: the constructor call and the dispatch, composed, never fault. The constructor
  equations (`subject_eq`, …) and the per-variant dispatch equations (`refText_SubjectRef`, …) are stated as well.
* D2 (strings): `JsString` (UTF-16 code units) replaces Lean `String`; `++` is `JsString.append`, and the literals are
  the source literals `JsString.ofUtf16 "…"`.
* D3 (the literal payload): the legacy `LiteralRef` carried the uninterpreted `axiom Unknown`; the emitted payload is
  the carrier `TsLean.Unknown` (H-14). `refText_literal` holds for every carrier value.
-/

namespace TsLeanProofs.SchemaUnionWidening

open TsLean TsLeanCorpus.Apps.SchemaUnionWidening

/-- The emitted `ValueRef` union (local abbreviation for readability only). -/
abbrev ValueRef := Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728

/-! ## Constructor equations -/

/-- `subject(path)` builds the `SubjectRef` variant holding `path`, and never faults. -/
theorem subject_eq {ε : Type} (p : JsString) :
    (subject p : JsResult ε ValueRef) = pure (.SubjectRef { path := p }) := rfl

/-- `subjectId()` builds the `SubjectIdRef` variant, and never faults. -/
theorem subjectId_eq {ε : Type} :
    (subjectId : JsResult ε ValueRef) = pure (.SubjectIdRef {}) := rfl

/-- `resource(path)` builds the `ResourceRef` variant holding `path`, and never faults. -/
theorem resource_eq {ε : Type} (p : JsString) :
    (resource p : JsResult ε ValueRef) = pure (.ResourceRef { path := p }) := rfl

/-- `action()` builds the `ActionRef` variant, and never faults. -/
theorem action_eq {ε : Type} :
    (action : JsResult ε ValueRef) = pure (.ActionRef {}) := rfl

/-- `literal(value)` builds the `LiteralRef` variant holding the carrier value unchanged, and never faults. -/
theorem literal_eq {ε : Type} (v : Unknown) :
    (literal v : JsResult ε ValueRef) = pure (.LiteralRef { value := v }) := rfl

/-! ## `refText`: one equation per variant (the dispatch is exhaustive and never faults) -/

theorem refText_SubjectRef {ε : Type} (r : Record_RecordSubjectRefᵤ002D376040968c75) :
    (refText (.SubjectRef r) : JsResult ε JsString) =
      pure (JsString.append (JsString.ofUtf16 "subject.") r.path) := rfl

theorem refText_SubjectIdRef {ε : Type} (r : Record_RecordSubjectIdRefᵤ002D2d9b305be449) :
    (refText (.SubjectIdRef r) : JsResult ε JsString) = pure (JsString.ofUtf16 "subject.id") := rfl

theorem refText_ResourceRef {ε : Type} (r : Record_RecordResourceRefᵤ002D376040968c75) :
    (refText (.ResourceRef r) : JsResult ε JsString) =
      pure (JsString.append (JsString.ofUtf16 "resource.") r.path) := rfl

theorem refText_ActionRef {ε : Type} (r : Record_RecordActionRefᵤ002D2d9b305be449) :
    (refText (.ActionRef r) : JsResult ε JsString) = pure (JsString.ofUtf16 "action") := rfl

/-- The `LiteralRef` payload never affects `refText`: the dispatch is on `_tag` alone. -/
theorem refText_LiteralRef {ε : Type} (r : Record_RecordLiteralRefᵤ002Daf1ad33ac32d) :
    (refText (.LiteralRef r) : JsResult ε JsString) = pure (JsString.ofUtf16 "literal") := rfl

/-! ## The legacy theorems, restated (D1–D3) -/

/-- Legacy `refText_subject`. -/
theorem refText_subject {ε : Type} (p : JsString) :
    (subject p >>= refText : JsResult ε JsString) =
      pure (JsString.append (JsString.ofUtf16 "subject.") p) := rfl

/-- Legacy `refText_subjectId`. -/
theorem refText_subjectId {ε : Type} :
    (subjectId >>= refText : JsResult ε JsString) = pure (JsString.ofUtf16 "subject.id") := rfl

/-- Legacy `refText_resource`. -/
theorem refText_resource {ε : Type} (p : JsString) :
    (resource p >>= refText : JsResult ε JsString) =
      pure (JsString.append (JsString.ofUtf16 "resource.") p) := rfl

/-- Legacy `refText_action`. -/
theorem refText_action {ε : Type} :
    (action >>= refText : JsResult ε JsString) = pure (JsString.ofUtf16 "action") := rfl

/-- Legacy `refText_literal`: general over EVERY carrier value (D3). -/
theorem refText_literal {ε : Type} (v : Unknown) :
    (literal v >>= refText : JsResult ε JsString) = pure (JsString.ofUtf16 "literal") := rfl

/-- Legacy `isPathRef_subject`. -/
theorem isPathRef_subject {ε : Type} (p : JsString) :
    (subject p >>= isPathRef : JsResult ε Bool) = pure true := rfl

/-- Legacy `isPathRef_resource`. -/
theorem isPathRef_resource {ε : Type} (p : JsString) :
    (resource p >>= isPathRef : JsResult ε Bool) = pure true := rfl

/-- Legacy `isPathRef_subjectId`. -/
theorem isPathRef_subjectId {ε : Type} :
    (subjectId >>= isPathRef : JsResult ε Bool) = pure false := rfl

/-- Legacy `isPathRef_action`. -/
theorem isPathRef_action {ε : Type} :
    (action >>= isPathRef : JsResult ε Bool) = pure false := rfl

/-- New (no legacy counterpart): a `LiteralRef` is not a path reference, for every carrier value. -/
theorem isPathRef_literal {ε : Type} (v : Unknown) :
    (literal v >>= isPathRef : JsResult ε Bool) = pure false := rfl

end TsLeanProofs.SchemaUnionWidening
