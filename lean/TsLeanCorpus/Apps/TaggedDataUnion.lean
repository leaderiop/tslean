import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.TaggedDataUnion
-- generated from apps/tagged-data-union.ts — do not edit
/-- `EvaluationErrorMissingResource`: the canonical shape `Shape_attribute_0aa36796` (structural identity, T-P2-09-F4). -/
abbrev Record_EvaluationErrorMissingResource := TsLeanCorpus.Shapes.Shape_attribute_0aa36796
/-- `EvaluationErrorCircularRoleInheritance`: the canonical shape `Shape_cycle_roleName_bc585437` (structural identity, T-P2-09-F4). -/
abbrev Record_EvaluationErrorCircularRoleInheritance := TsLeanCorpus.Shapes.Shape_cycle_roleName_bc585437
/-- `EvaluationError`: tagged union (tag `_tag`), one constructor per variant (T-P0-29). -/
inductive Union_EvaluationError where
  | MissingResource (v : TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorMissingResource)
  | CircularRoleInheritance (v : TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorCircularRoleInheritance)
def Union_EvaluationError.tsTag : TsLeanCorpus.Apps.TaggedDataUnion.Union_EvaluationError → TsLean.JsString
  | .MissingResource _ => (TsLean.JsString.ofUtf16 "MissingResource")
  | .CircularRoleInheritance _ => (TsLean.JsString.ofUtf16 "CircularRoleInheritance")
def Union_EvaluationError.tsAs_MissingResource : TsLeanCorpus.Apps.TaggedDataUnion.Union_EvaluationError → Option TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorMissingResource
  | .MissingResource v => some v
  | _ => none
def Union_EvaluationError.tsAs_CircularRoleInheritance : TsLeanCorpus.Apps.TaggedDataUnion.Union_EvaluationError → Option TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorCircularRoleInheritance
  | .CircularRoleInheritance v => some v
  | _ => none
/-- `QadiErrorCircularRoleInheritance`: the canonical shape `Shape_cycle_roleName_bc585437` (structural identity, T-P2-09-F4). -/
abbrev Record_QadiErrorCircularRoleInheritance := TsLeanCorpus.Shapes.Shape_cycle_roleName_bc585437
/-- `QadiErrorMissingResource`: the canonical shape `Shape_attribute_0aa36796` (structural identity, T-P2-09-F4). -/
abbrev Record_QadiErrorMissingResource := TsLeanCorpus.Shapes.Shape_attribute_0aa36796
/-- `QadiErrorInvalidBoundedPermits`: the canonical shape `Shape_permits_ad727a43` (structural identity, T-P2-09-F4). -/
abbrev Record_QadiErrorInvalidBoundedPermits := TsLeanCorpus.Shapes.Shape_permits_ad727a43
/-- `QadiError`: tagged union (tag `_tag`), one constructor per variant (T-P0-29). -/
inductive Union_QadiError where
  | CircularRoleInheritance (v : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorCircularRoleInheritance)
  | MissingResource (v : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorMissingResource)
  | InvalidBoundedPermits (v : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorInvalidBoundedPermits)
def Union_QadiError.tsTag : TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError → TsLean.JsString
  | .CircularRoleInheritance _ => (TsLean.JsString.ofUtf16 "CircularRoleInheritance")
  | .MissingResource _ => (TsLean.JsString.ofUtf16 "MissingResource")
  | .InvalidBoundedPermits _ => (TsLean.JsString.ofUtf16 "InvalidBoundedPermits")
def Union_QadiError.tsAs_CircularRoleInheritance : TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError → Option TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorCircularRoleInheritance
  | .CircularRoleInheritance v => some v
  | _ => none
def Union_QadiError.tsAs_MissingResource : TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError → Option TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorMissingResource
  | .MissingResource v => some v
  | _ => none
def Union_QadiError.tsAs_InvalidBoundedPermits : TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError → Option TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorInvalidBoundedPermits
  | .InvalidBoundedPermits v => some v
  | _ => none
/-- `DecisionAllow`: the canonical shape `Shape_durationMillis_subjectId_b3e44954` (structural identity, T-P2-09-F4). -/
abbrev Record_DecisionAllow := TsLeanCorpus.Shapes.Shape_durationMillis_subjectId_b3e44954
/-- `DecisionDeny`: the canonical shape `Shape_reason_subjectId_58705b84` (structural identity, T-P2-09-F4). -/
abbrev Record_DecisionDeny := TsLeanCorpus.Shapes.Shape_reason_subjectId_58705b84
/-- `Decision`: tagged union (tag `_tag`), one constructor per variant (T-P0-29). -/
inductive Union_Decision where
  | Allow (v : TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionAllow)
  | Deny (v : TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionDeny)
def Union_Decision.tsTag : TsLeanCorpus.Apps.TaggedDataUnion.Union_Decision → TsLean.JsString
  | .Allow _ => (TsLean.JsString.ofUtf16 "Allow")
  | .Deny _ => (TsLean.JsString.ofUtf16 "Deny")
def Union_Decision.tsAs_Allow : TsLeanCorpus.Apps.TaggedDataUnion.Union_Decision → Option TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionAllow
  | .Allow v => some v
  | _ => none
def Union_Decision.tsAs_Deny : TsLeanCorpus.Apps.TaggedDataUnion.Union_Decision → Option TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionDeny
  | .Deny v => some v
  | _ => none
/-- `MissingResource`: the canonical shape `Shape_tag_attribute_27b1cec6` (structural identity, T-P2-09-F4). -/
abbrev Record_MissingResource := TsLeanCorpus.Shapes.Shape_tag_attribute_27b1cec6
/-- `CircularRoleInheritance`: the canonical shape `Shape_tag_cycle_roleName_e9b9c0bc` (structural identity, T-P2-09-F4). -/
abbrev Record_CircularRoleInheritance := TsLeanCorpus.Shapes.Shape_tag_cycle_roleName_e9b9c0bc
/-- `InvalidBoundedPermits`: the canonical shape `Shape_tag_permits_f065f5f6` (structural identity, T-P2-09-F4). -/
abbrev Record_InvalidBoundedPermits := TsLeanCorpus.Shapes.Shape_tag_permits_f065f5f6
/-- `Allow`: the canonical shape `Shape_tag_durationMillis_subjectId_079113d0` (structural identity, T-P2-09-F4). -/
abbrev Record_Allow := TsLeanCorpus.Shapes.Shape_tag_durationMillis_subjectId_079113d0
/-- `Deny`: the canonical shape `Shape_tag_reason_subjectId_f0de425c` (structural identity, T-P2-09-F4). -/
abbrev Record_Deny := TsLeanCorpus.Shapes.Shape_tag_reason_subjectId_f0de425c
/-- `EnumAllowDeny`: a union of string literals (Allow | Deny). -/
abbrev Enum_EnumAllowDeny := TsLean.JsString
/-- `Trace`: the canonical shape `Shape_label_policyTag_24041c45` (structural identity, T-P2-09-F4). -/
abbrev Record_Trace := TsLeanCorpus.Shapes.Shape_label_policyTag_24041c45
/-- `StampInput`: the canonical shape `Shape_event_subjectId_9273488c` (structural identity, T-P2-09-F4). -/
abbrev Record_StampInput := TsLeanCorpus.Shapes.Shape_event_subjectId_9273488c
/-- `Stamp`: the canonical shape `Shape_event_subjectId_9273488c` (structural identity, T-P2-09-F4). -/
abbrev Record_Stamp := TsLeanCorpus.Shapes.Shape_event_subjectId_9273488c
/-- `EnumCircularRoleInheritanceInvalidBoundedPermitsMissingResource`: a union of string literals (CircularRoleInheritance | InvalidBoundedPermits | MissingResource). -/
abbrev Enum_EnumCircularRoleInheritanceInvalidBoundedPermitsMissingResource := TsLean.JsString
end TsLeanCorpus.Apps.TaggedDataUnion

namespace TsLeanCorpus.Apps.TaggedDataUnion
-- generated from apps/tagged-data-union.ts — do not edit
def errorCode {ε : Type} (self : TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError) : TsLean.JsResult ε TsLean.JsString :=
  do
    if ((TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError.tsTag self) == (TsLean.JsString.ofUtf16 "MissingResource")) then
      return (TsLean.JsString.ofUtf16 "ACL001")
    else if ((TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError.tsTag self) == (TsLean.JsString.ofUtf16 "CircularRoleInheritance")) then
      return (TsLean.JsString.ofUtf16 "ACL002")
    else if ((TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError.tsTag self) == (TsLean.JsString.ofUtf16 "InvalidBoundedPermits")) then
      return (TsLean.JsString.ofUtf16 "ACL003")
    TsLean.failModel TsLean.ModelError.unsupported
def isAllow {ε : Type} (self : TsLeanCorpus.Apps.TaggedDataUnion.Union_Decision) : TsLean.JsResult ε Bool :=
  do
    return ((TsLeanCorpus.Apps.TaggedDataUnion.Union_Decision.tsTag self) == (TsLean.JsString.ofUtf16 "Allow"))
def missingAttribute {ε : Type} (self : TsLeanCorpus.Apps.TaggedDataUnion.Record_MissingResource) : TsLean.JsResult ε TsLean.JsString :=
  do
    return self.«attribute»
def stampSubjectId {ε : Type} (self : TsLeanCorpus.Apps.TaggedDataUnion.Record_Stamp) : TsLean.JsResult ε TsLean.JsString :=
  do
    return self.subjectId
def traceLabel {ε : Type} (self : TsLeanCorpus.Apps.TaggedDataUnion.Record_Trace) : TsLean.JsResult ε TsLean.JsString :=
  do
    return self.label
def tracePolicyTag {ε : Type} (self : TsLeanCorpus.Apps.TaggedDataUnion.Record_Trace) : TsLean.JsResult ε TsLean.JsString :=
  do
    return self.policyTag
end TsLeanCorpus.Apps.TaggedDataUnion

namespace TsLeanCorpus.Apps.TaggedDataUnion
-- extern signatures for apps/tagged-data-union.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.TaggedDataUnion
