import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.TaggedDataUnion

/-!
# EffectDataGuards — the tagged data classes reach Lean faithfully (T-P5-02)

The Effect adapter maps a tagged data class (`Data.TaggedError`,
`Data.TaggedClass`, `Data.Class`, `Schema.TaggedError`; EL-COMP-011 §6) as the
record of its declared data fields plus `_tag`, and a union of them as a `_tag`
union. Four functions of `fixtures/apps/tagged-data-union.ts` became
extractable through it: `errorCode`, `isAllow`, `missingAttribute`,
`stampSubjectId`. These theorems state their emitted meaning for EVERY payload
(not only the sampled ones), so a change of the emission that alters a result
fails the build.

The concrete results agree with Node on the real `effect@4.0.0-rc.117` classes:
`packages/front/test/adapter-effect.test.ts` runs the TypeScript fixture on real
instances (`new MissingResource({ attribute })`, `new Allow(…)`, …) and
`#guard`-evaluates the same committed Lean on the Node-derived values.

* `errorCode` switches on `self._tag` over `QadiError = EvaluationError |
  InvalidBoundedPermits` (a union flattening another union alias): each variant
  answers its code; the switch is exhaustive, so the emitted fall-through
  `failModel` is unreachable (`errorCode_*` cover every constructor).
* `isAllow` compares the tag of a `Decision = Allow | Deny`.
* `missingAttribute` / `stampSubjectId` read a declared data field; the Error
  and Pipeable members of the instances are not in the record (reading one is
  refused, TSL-E401).
-/

namespace TsLeanProofs.EffectDataGuards

open TsLean TsLeanCorpus.Apps.TaggedDataUnion

/-- `errorCode` of a `MissingResource` is `"ACL001"`, whatever the payload. -/
theorem errorCode_missingResource {ε : Type} (r : Record_QadiErrorMissingResource) :
    errorCode (ε := ε) (.MissingResource r) = pure (JsString.ofUtf16 "ACL001") := by
  simp [errorCode, Union_QadiError.tsTag]

/-- `errorCode` of a `CircularRoleInheritance` is `"ACL002"`. -/
theorem errorCode_circularRoleInheritance {ε : Type} (r : Record_QadiErrorCircularRoleInheritance) :
    errorCode (ε := ε) (.CircularRoleInheritance r) = pure (JsString.ofUtf16 "ACL002") := by
  have h : JsString.ofUtf16 "CircularRoleInheritance" ≠ JsString.ofUtf16 "MissingResource" := by decide
  simp [errorCode, Union_QadiError.tsTag, h]

/-- `errorCode` of an `InvalidBoundedPermits` is `"ACL003"`. -/
theorem errorCode_invalidBoundedPermits {ε : Type} (r : Record_QadiErrorInvalidBoundedPermits) :
    errorCode (ε := ε) (.InvalidBoundedPermits r) = pure (JsString.ofUtf16 "ACL003") := by
  have h₁ : JsString.ofUtf16 "InvalidBoundedPermits" ≠ JsString.ofUtf16 "MissingResource" := by decide
  have h₂ : JsString.ofUtf16 "InvalidBoundedPermits" ≠ JsString.ofUtf16 "CircularRoleInheritance" := by decide
  simp [errorCode, Union_QadiError.tsTag, h₁, h₂]

/-- `errorCode` never fails: every constructor answers (the exhaustive switch's
fall-through is unreachable). -/
theorem errorCode_total {ε : Type} (e : Union_QadiError) :
    ∃ code, errorCode (ε := ε) e = pure code := by
  cases e with
  | CircularRoleInheritance r => exact ⟨_, errorCode_circularRoleInheritance r⟩
  | MissingResource r => exact ⟨_, errorCode_missingResource r⟩
  | InvalidBoundedPermits r => exact ⟨_, errorCode_invalidBoundedPermits r⟩

/-- `isAllow` of an `Allow` is `true`. -/
theorem isAllow_allow {ε : Type} (r : Record_DecisionAllow) :
    isAllow (ε := ε) (.Allow r) = pure true := by
  simp [isAllow, Union_Decision.tsTag]

/-- `isAllow` of a `Deny` is `false`. -/
theorem isAllow_deny {ε : Type} (r : Record_DecisionDeny) :
    isAllow (ε := ε) (.Deny r) = pure false := by
  have h : (JsString.ofUtf16 "Deny" == JsString.ofUtf16 "Allow") = false := by decide
  simp [isAllow, Union_Decision.tsTag, h]

/-- `missingAttribute` reads the declared `attribute` field. -/
theorem missingAttribute_eq {ε : Type} (r : Record_MissingResource) :
    missingAttribute (ε := ε) r = pure r.attribute := rfl

/-- `stampSubjectId` reads the `subjectId` field `Data.Class<StampInput>` copies. -/
theorem stampSubjectId_eq {ε : Type} (r : Record_Stamp) :
    stampSubjectId (ε := ε) r = pure r.subjectId := rfl

end TsLeanProofs.EffectDataGuards
