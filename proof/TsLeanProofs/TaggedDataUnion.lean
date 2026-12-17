import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.TaggedDataUnion

/-!
# TaggedDataUnion — the legacy theorems over the GENERATED corpus (T-P5-04e)

Ports the twelve theorems of `proof/Proof/TaggedDataUnion.lean` (INV-PILOT-023) to
`TsLeanCorpus.Apps.TaggedDataUnion`, the Effect adapter's emission of
`fixtures/apps/tagged-data-union.ts` (T-P5-02 / T-P5-03b). The per-theorem mapping is in
`.plan/reports/P5-proof-port/T-P5-04e.md`.

## What is emitted (read first)

* A class-form tagged data class (`Schema.TaggedError`, `Data.TaggedError`, `Data.TaggedClass`)
  is the record of its declared fields plus `_tag`; `Data.Class<StampInput>` copies
  `StampInput`'s fields (EL-COMP-011 §6). Records are canonical shapes (T-P2-09-F4), so they are
  built with `{ _tag := …, «attribute» := … }` rather than the legacy positional `mk`.
* A union of tagged classes (`Decision = Allow | Deny`, `QadiError = EvaluationError |
  InvalidBoundedPermits`, flattened) is an `inductive` with one constructor per variant, each
  holding the variant's record WITHOUT its `_tag` (the constructor is the tag).
* Every function is generic in the fault type `ε` and returns `JsResult ε _`; every equality is
  stated as `= pure v` for every `ε`.
* Strings are `JsString` (`JsString.ofUtf16 "…"`), numbers `JsNum`; no `Nat` and no `String`.

## Divergences from the legacy theorems

* D1: the legacy constructors took positional payloads (`QadiError.MissingResource r`,
  `Decision.Allow subjectId durationMillis : Nat`); here each takes the variant's record, so the
  theorems quantify over EVERY record (the legacy `Nat` duration is a `JsNum` field of it).
* D2: the legacy `attribute_` escape is gone: the field is `«attribute»`, the TS name verbatim.
* D3: `errorCode`'s exhaustive `switch` ends in an emitted `failModel` fall-through;
  `errorCode_total` (new) shows it is unreachable for every value of the union.
* D4: `Trace.policyTag : Policy["_tag"]` is a string (`JsString`) whose codec admits only
  `"Allow" | "Deny"`; the theorems hold for every `JsString`, the wider domain.
-/

namespace TsLeanProofs.TaggedDataUnion

open TsLean TsLean.Spec TsLeanCorpus.Apps.TaggedDataUnion

/-! ## `missingAttribute` -/

/-- Legacy `missingAttribute_reads_own_field`: the declared `attribute` field, for every record. -/
theorem missingAttribute_reads_own_field {ε : Type} (r : Record_MissingResource) :
    missingAttribute (ε := ε) r = pure r.«attribute» := rfl

/-- Legacy `missingAttribute_concrete`. -/
theorem missingAttribute_concrete {ε : Type} :
    missingAttribute (ε := ε)
        { _tag := JsString.ofUtf16 "MissingResource", «attribute» := JsString.ofUtf16 "role" } =
      pure (JsString.ofUtf16 "role") := rfl

/-! ## `errorCode` over `QadiError` (the flattened union) -/

/-- Legacy `errorCode_missingResource`, for every payload. -/
theorem errorCode_missingResource {ε : Type} (r : Record_QadiErrorMissingResource) :
    errorCode (ε := ε) (.MissingResource r) = pure (JsString.ofUtf16 "ACL001") := by
  simp [errorCode, Union_QadiError.tsTag]

/-- Legacy `errorCode_circularRoleInheritance`, for every payload (`roleName`, `cycle`). -/
theorem errorCode_circularRoleInheritance {ε : Type} (r : Record_QadiErrorCircularRoleInheritance) :
    errorCode (ε := ε) (.CircularRoleInheritance r) = pure (JsString.ofUtf16 "ACL002") := by
  have h : JsString.ofUtf16 "CircularRoleInheritance" ≠ JsString.ofUtf16 "MissingResource" := by
    decide
  simp [errorCode, Union_QadiError.tsTag, h]

/-- Legacy `errorCode_invalidBoundedPermits`, for every payload (the legacy `permits : Nat` is a
`JsNum` field of the record). -/
theorem errorCode_invalidBoundedPermits {ε : Type} (r : Record_QadiErrorInvalidBoundedPermits) :
    errorCode (ε := ε) (.InvalidBoundedPermits r) = pure (JsString.ofUtf16 "ACL003") := by
  have h₁ : JsString.ofUtf16 "InvalidBoundedPermits" ≠ JsString.ofUtf16 "MissingResource" := by
    decide
  have h₂ : JsString.ofUtf16 "InvalidBoundedPermits" ≠
      JsString.ofUtf16 "CircularRoleInheritance" := by decide
  simp [errorCode, Union_QadiError.tsTag, h₁, h₂]

/-- New (D3): the emitted fall-through `failModel` is unreachable; every variant answers. -/
theorem errorCode_total {ε : Type} (e : Union_QadiError) :
    ∃ code, errorCode (ε := ε) e = pure code := by
  cases e with
  | CircularRoleInheritance r => exact ⟨_, errorCode_circularRoleInheritance r⟩
  | MissingResource r => exact ⟨_, errorCode_missingResource r⟩
  | InvalidBoundedPermits r => exact ⟨_, errorCode_invalidBoundedPermits r⟩

/-! ## `isAllow` over `Decision` -/

/-- Legacy `isAllow_allow`, for every payload (`subjectId`, `durationMillis`). -/
theorem isAllow_allow {ε : Type} (r : Record_DecisionAllow) :
    isAllow (ε := ε) (.Allow r) = pure true := by
  simp [isAllow, Union_Decision.tsTag]

/-- Legacy `isAllow_deny`, for every payload (`subjectId`, `reason`). -/
theorem isAllow_deny {ε : Type} (r : Record_DecisionDeny) :
    isAllow (ε := ε) (.Deny r) = pure false := by
  have h : (JsString.ofUtf16 "Deny" == JsString.ofUtf16 "Allow") = false := by decide
  simp [isAllow, Union_Decision.tsTag, h]

/-! ## `Trace` (`policyTag : Policy["_tag"]`, widened to a string) -/

/-- Legacy `traceLabel_reads_own_field`. -/
theorem traceLabel_reads_own_field {ε : Type} (t : Record_Trace) :
    traceLabel (ε := ε) t = pure t.label := rfl

/-- Legacy `tracePolicyTag_reads_own_field` (D4: every `JsString`). -/
theorem tracePolicyTag_reads_own_field {ε : Type} (t : Record_Trace) :
    tracePolicyTag (ε := ε) t = pure t.policyTag := rfl

/-- Legacy `tracePolicyTag_concrete`. -/
theorem tracePolicyTag_concrete {ε : Type} :
    tracePolicyTag (ε := ε)
        { policyTag := JsString.ofUtf16 "Allow", label := JsString.ofUtf16 "root" } =
      pure (JsString.ofUtf16 "Allow") := rfl

/-! ## `Stamp` (`class Stamp extends Data.Class<StampInput>`) -/

/-- Legacy `stampSubjectId_reads_own_field`: the `subjectId` field `Data.Class<StampInput>` copies. -/
theorem stampSubjectId_reads_own_field {ε : Type} (s : Record_Stamp) :
    stampSubjectId (ε := ε) s = pure s.subjectId := rfl

/-- Legacy `stampSubjectId_concrete`. -/
theorem stampSubjectId_concrete {ε : Type} :
    stampSubjectId (ε := ε)
        { subjectId := JsString.ofUtf16 "s1", event := JsString.ofUtf16 "login" } =
      pure (JsString.ofUtf16 "s1") := rfl

end TsLeanProofs.TaggedDataUnion
