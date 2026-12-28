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
/-- `EvaluationError`: the canonical shape `Union_CircularRoleInheritance_MissingResource_d7e8372b` (structural identity, T-P6-295). -/
abbrev Union_EvaluationError := TsLeanCorpus.Shapes.Union_CircularRoleInheritance_MissingResource_d7e8372b
namespace Union_EvaluationError
export TsLeanCorpus.Shapes.Union_CircularRoleInheritance_MissingResource_d7e8372b (MissingResource CircularRoleInheritance tsTag tsAs_MissingResource tsAs_CircularRoleInheritance)
end Union_EvaluationError
/-- `QadiErrorCircularRoleInheritance`: the canonical shape `Shape_cycle_roleName_bc585437` (structural identity, T-P2-09-F4). -/
abbrev Record_QadiErrorCircularRoleInheritance := TsLeanCorpus.Shapes.Shape_cycle_roleName_bc585437
/-- `QadiErrorMissingResource`: the canonical shape `Shape_attribute_0aa36796` (structural identity, T-P2-09-F4). -/
abbrev Record_QadiErrorMissingResource := TsLeanCorpus.Shapes.Shape_attribute_0aa36796
/-- `QadiErrorInvalidBoundedPermits`: the canonical shape `Shape_permits_ad727a43` (structural identity, T-P2-09-F4). -/
abbrev Record_QadiErrorInvalidBoundedPermits := TsLeanCorpus.Shapes.Shape_permits_ad727a43
/-- `QadiError`: the canonical shape `Union_CircularRoleInheritance_InvalidBoundedPe_17869c14` (structural identity, T-P6-295). -/
abbrev Union_QadiError := TsLeanCorpus.Shapes.Union_CircularRoleInheritance_InvalidBoundedPe_17869c14
namespace Union_QadiError
export TsLeanCorpus.Shapes.Union_CircularRoleInheritance_InvalidBoundedPe_17869c14 (CircularRoleInheritance MissingResource InvalidBoundedPermits tsTag tsAs_CircularRoleInheritance tsAs_MissingResource tsAs_InvalidBoundedPermits)
end Union_QadiError
/-- `DecisionAllow`: the canonical shape `Shape_durationMillis_subjectId_b3e44954` (structural identity, T-P2-09-F4). -/
abbrev Record_DecisionAllow := TsLeanCorpus.Shapes.Shape_durationMillis_subjectId_b3e44954
/-- `DecisionDeny`: the canonical shape `Shape_reason_subjectId_58705b84` (structural identity, T-P2-09-F4). -/
abbrev Record_DecisionDeny := TsLeanCorpus.Shapes.Shape_reason_subjectId_58705b84
/-- `Decision`: the canonical shape `Union_Allow_Deny_d3211691` (structural identity, T-P6-295). -/
abbrev Union_Decision := TsLeanCorpus.Shapes.Union_Allow_Deny_d3211691
namespace Union_Decision
export TsLeanCorpus.Shapes.Union_Allow_Deny_d3211691 (Allow Deny tsTag tsAs_Allow tsAs_Deny)
end Union_Decision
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

namespace TsLeanCorpus.Apps.TaggedDataUnion.Codec
  -- codecs of apps/tagged-data-union.ts's records and unions (T-VAL-05) — do not edit
  /-- `EvaluationErrorMissingResource` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_EvaluationErrorMissingResource (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorMissingResource) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("attribute", TsLean.Oracle.encStr x.«attribute»)])
  /-- `{rec}` → `EvaluationErrorMissingResource`: declared fields only, required fields present. -/
  def dec_Record_EvaluationErrorMissingResource (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorMissingResource := do
    let fields ← TsLean.Oracle.recFields ["attribute"] v
    let f0 ← TsLean.Oracle.reqField fields "attribute" TsLean.Oracle.decStr
    pure ({ «attribute» := f0 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorMissingResource)
  /-- `EvaluationErrorMissingResource` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_EvaluationErrorMissingResource (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorMissingResource) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "MissingResource"))] ++ [("attribute", TsLean.Oracle.encStr x.«attribute»)])
  /-- `EvaluationErrorCircularRoleInheritance` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_EvaluationErrorCircularRoleInheritance (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorCircularRoleInheritance) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("roleName", TsLean.Oracle.encStr x.roleName)] ++ [("cycle", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.cycle)])
  /-- `{rec}` → `EvaluationErrorCircularRoleInheritance`: declared fields only, required fields present. -/
  def dec_Record_EvaluationErrorCircularRoleInheritance (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorCircularRoleInheritance := do
    let fields ← TsLean.Oracle.recFields ["roleName", "cycle"] v
    let f0 ← TsLean.Oracle.reqField fields "roleName" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "cycle" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ roleName := f0, cycle := f1 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorCircularRoleInheritance)
  /-- `EvaluationErrorCircularRoleInheritance` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_EvaluationErrorCircularRoleInheritance (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_EvaluationErrorCircularRoleInheritance) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "CircularRoleInheritance"))] ++ [("roleName", TsLean.Oracle.encStr x.roleName)] ++ [("cycle", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.cycle)])
  /-- `EvaluationError` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/
  def enc_Union_EvaluationError : TsLeanCorpus.Apps.TaggedDataUnion.Union_EvaluationError → TsLean.TslValue
    | .MissingResource r => TsLean.TslValue.variant "MissingResource" (TsLeanCorpus.Apps.TaggedDataUnion.Codec.enc_Record_EvaluationErrorMissingResource r)
    | .CircularRoleInheritance r => TsLean.TslValue.variant "CircularRoleInheritance" (TsLeanCorpus.Apps.TaggedDataUnion.Codec.enc_Record_EvaluationErrorCircularRoleInheritance r)
  /-- `{variant}` → `EvaluationError`: an undeclared tag is malformed. -/
  def dec_Union_EvaluationError (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Union_EvaluationError :=
    match v with
    | .variant "MissingResource" r => TsLeanCorpus.Apps.TaggedDataUnion.Union_EvaluationError.MissingResource <$> TsLeanCorpus.Apps.TaggedDataUnion.Codec.dec_Record_EvaluationErrorMissingResource r
    | .variant "CircularRoleInheritance" r => TsLeanCorpus.Apps.TaggedDataUnion.Union_EvaluationError.CircularRoleInheritance <$> TsLeanCorpus.Apps.TaggedDataUnion.Codec.dec_Record_EvaluationErrorCircularRoleInheritance r
    | v => TsLean.Oracle.malformed "a variant of EvaluationError" v
  /-- `EvaluationError` → the structural encoding an unguided capture of the value gives: that of the variant's record, its tag included, no `{variant}` wrapper. -/
  def encS_Union_EvaluationError : TsLeanCorpus.Apps.TaggedDataUnion.Union_EvaluationError → TsLean.TslValue
    | .MissingResource r => TsLeanCorpus.Apps.TaggedDataUnion.Codec.encS_Record_EvaluationErrorMissingResource r
    | .CircularRoleInheritance r => TsLeanCorpus.Apps.TaggedDataUnion.Codec.encS_Record_EvaluationErrorCircularRoleInheritance r
  /-- `QadiErrorCircularRoleInheritance` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_QadiErrorCircularRoleInheritance (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorCircularRoleInheritance) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("roleName", TsLean.Oracle.encStr x.roleName)] ++ [("cycle", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.cycle)])
  /-- `{rec}` → `QadiErrorCircularRoleInheritance`: declared fields only, required fields present. -/
  def dec_Record_QadiErrorCircularRoleInheritance (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorCircularRoleInheritance := do
    let fields ← TsLean.Oracle.recFields ["roleName", "cycle"] v
    let f0 ← TsLean.Oracle.reqField fields "roleName" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "cycle" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ roleName := f0, cycle := f1 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorCircularRoleInheritance)
  /-- `QadiErrorCircularRoleInheritance` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_QadiErrorCircularRoleInheritance (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorCircularRoleInheritance) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "CircularRoleInheritance"))] ++ [("roleName", TsLean.Oracle.encStr x.roleName)] ++ [("cycle", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.cycle)])
  /-- `QadiErrorMissingResource` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_QadiErrorMissingResource (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorMissingResource) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("attribute", TsLean.Oracle.encStr x.«attribute»)])
  /-- `{rec}` → `QadiErrorMissingResource`: declared fields only, required fields present. -/
  def dec_Record_QadiErrorMissingResource (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorMissingResource := do
    let fields ← TsLean.Oracle.recFields ["attribute"] v
    let f0 ← TsLean.Oracle.reqField fields "attribute" TsLean.Oracle.decStr
    pure ({ «attribute» := f0 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorMissingResource)
  /-- `QadiErrorMissingResource` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_QadiErrorMissingResource (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorMissingResource) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "MissingResource"))] ++ [("attribute", TsLean.Oracle.encStr x.«attribute»)])
  /-- `QadiErrorInvalidBoundedPermits` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_QadiErrorInvalidBoundedPermits (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorInvalidBoundedPermits) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("permits", TsLean.Oracle.encNum x.permits)])
  /-- `{rec}` → `QadiErrorInvalidBoundedPermits`: declared fields only, required fields present. -/
  def dec_Record_QadiErrorInvalidBoundedPermits (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorInvalidBoundedPermits := do
    let fields ← TsLean.Oracle.recFields ["permits"] v
    let f0 ← TsLean.Oracle.reqField fields "permits" TsLean.Oracle.decNum
    pure ({ permits := f0 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorInvalidBoundedPermits)
  /-- `QadiErrorInvalidBoundedPermits` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_QadiErrorInvalidBoundedPermits (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_QadiErrorInvalidBoundedPermits) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "InvalidBoundedPermits"))] ++ [("permits", TsLean.Oracle.encNum x.permits)])
  /-- `QadiError` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/
  def enc_Union_QadiError : TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError → TsLean.TslValue
    | .CircularRoleInheritance r => TsLean.TslValue.variant "CircularRoleInheritance" (TsLeanCorpus.Apps.TaggedDataUnion.Codec.enc_Record_QadiErrorCircularRoleInheritance r)
    | .MissingResource r => TsLean.TslValue.variant "MissingResource" (TsLeanCorpus.Apps.TaggedDataUnion.Codec.enc_Record_QadiErrorMissingResource r)
    | .InvalidBoundedPermits r => TsLean.TslValue.variant "InvalidBoundedPermits" (TsLeanCorpus.Apps.TaggedDataUnion.Codec.enc_Record_QadiErrorInvalidBoundedPermits r)
  /-- `{variant}` → `QadiError`: an undeclared tag is malformed. -/
  def dec_Union_QadiError (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError :=
    match v with
    | .variant "CircularRoleInheritance" r => TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError.CircularRoleInheritance <$> TsLeanCorpus.Apps.TaggedDataUnion.Codec.dec_Record_QadiErrorCircularRoleInheritance r
    | .variant "MissingResource" r => TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError.MissingResource <$> TsLeanCorpus.Apps.TaggedDataUnion.Codec.dec_Record_QadiErrorMissingResource r
    | .variant "InvalidBoundedPermits" r => TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError.InvalidBoundedPermits <$> TsLeanCorpus.Apps.TaggedDataUnion.Codec.dec_Record_QadiErrorInvalidBoundedPermits r
    | v => TsLean.Oracle.malformed "a variant of QadiError" v
  /-- `QadiError` → the structural encoding an unguided capture of the value gives: that of the variant's record, its tag included, no `{variant}` wrapper. -/
  def encS_Union_QadiError : TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError → TsLean.TslValue
    | .CircularRoleInheritance r => TsLeanCorpus.Apps.TaggedDataUnion.Codec.encS_Record_QadiErrorCircularRoleInheritance r
    | .MissingResource r => TsLeanCorpus.Apps.TaggedDataUnion.Codec.encS_Record_QadiErrorMissingResource r
    | .InvalidBoundedPermits r => TsLeanCorpus.Apps.TaggedDataUnion.Codec.encS_Record_QadiErrorInvalidBoundedPermits r
  /-- `DecisionAllow` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_DecisionAllow (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionAllow) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("subjectId", TsLean.Oracle.encStr x.subjectId)] ++ [("durationMillis", TsLean.Oracle.encNum x.durationMillis)])
  /-- `{rec}` → `DecisionAllow`: declared fields only, required fields present. -/
  def dec_Record_DecisionAllow (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionAllow := do
    let fields ← TsLean.Oracle.recFields ["subjectId", "durationMillis"] v
    let f0 ← TsLean.Oracle.reqField fields "subjectId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "durationMillis" TsLean.Oracle.decNum
    pure ({ subjectId := f0, durationMillis := f1 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionAllow)
  /-- `DecisionAllow` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_DecisionAllow (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionAllow) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Allow"))] ++ [("subjectId", TsLean.Oracle.encStr x.subjectId)] ++ [("durationMillis", TsLean.Oracle.encNum x.durationMillis)])
  /-- `DecisionDeny` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_DecisionDeny (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionDeny) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("subjectId", TsLean.Oracle.encStr x.subjectId)] ++ [("reason", TsLean.Oracle.encStr x.reason)])
  /-- `{rec}` → `DecisionDeny`: declared fields only, required fields present. -/
  def dec_Record_DecisionDeny (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionDeny := do
    let fields ← TsLean.Oracle.recFields ["subjectId", "reason"] v
    let f0 ← TsLean.Oracle.reqField fields "subjectId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "reason" TsLean.Oracle.decStr
    pure ({ subjectId := f0, reason := f1 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionDeny)
  /-- `DecisionDeny` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_DecisionDeny (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_DecisionDeny) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Deny"))] ++ [("subjectId", TsLean.Oracle.encStr x.subjectId)] ++ [("reason", TsLean.Oracle.encStr x.reason)])
  /-- `Decision` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/
  def enc_Union_Decision : TsLeanCorpus.Apps.TaggedDataUnion.Union_Decision → TsLean.TslValue
    | .Allow r => TsLean.TslValue.variant "Allow" (TsLeanCorpus.Apps.TaggedDataUnion.Codec.enc_Record_DecisionAllow r)
    | .Deny r => TsLean.TslValue.variant "Deny" (TsLeanCorpus.Apps.TaggedDataUnion.Codec.enc_Record_DecisionDeny r)
  /-- `{variant}` → `Decision`: an undeclared tag is malformed. -/
  def dec_Union_Decision (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Union_Decision :=
    match v with
    | .variant "Allow" r => TsLeanCorpus.Apps.TaggedDataUnion.Union_Decision.Allow <$> TsLeanCorpus.Apps.TaggedDataUnion.Codec.dec_Record_DecisionAllow r
    | .variant "Deny" r => TsLeanCorpus.Apps.TaggedDataUnion.Union_Decision.Deny <$> TsLeanCorpus.Apps.TaggedDataUnion.Codec.dec_Record_DecisionDeny r
    | v => TsLean.Oracle.malformed "a variant of Decision" v
  /-- `Decision` → the structural encoding an unguided capture of the value gives: that of the variant's record, its tag included, no `{variant}` wrapper. -/
  def encS_Union_Decision : TsLeanCorpus.Apps.TaggedDataUnion.Union_Decision → TsLean.TslValue
    | .Allow r => TsLeanCorpus.Apps.TaggedDataUnion.Codec.encS_Record_DecisionAllow r
    | .Deny r => TsLeanCorpus.Apps.TaggedDataUnion.Codec.encS_Record_DecisionDeny r
  /-- `MissingResource` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_MissingResource (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_MissingResource) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("attribute", TsLean.Oracle.encStr x.«attribute»)])
  /-- `{rec}` → `MissingResource`: declared fields only, required fields present. -/
  def dec_Record_MissingResource (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_MissingResource := do
    let fields ← TsLean.Oracle.recFields ["_tag", "attribute"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "MissingResource")
    let f1 ← TsLean.Oracle.reqField fields "attribute" TsLean.Oracle.decStr
    pure ({ _tag := f0, «attribute» := f1 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_MissingResource)
  /-- `CircularRoleInheritance` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_CircularRoleInheritance (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_CircularRoleInheritance) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("roleName", TsLean.Oracle.encStr x.roleName)] ++ [("cycle", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.cycle)] ++ [("_tag", TsLean.Oracle.encStr x._tag)])
  /-- `{rec}` → `CircularRoleInheritance`: declared fields only, required fields present. -/
  def dec_Record_CircularRoleInheritance (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_CircularRoleInheritance := do
    let fields ← TsLean.Oracle.recFields ["roleName", "cycle", "_tag"] v
    let f0 ← TsLean.Oracle.reqField fields "roleName" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "cycle" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    let f2 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "CircularRoleInheritance")
    pure ({ roleName := f0, cycle := f1, _tag := f2 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_CircularRoleInheritance)
  /-- `InvalidBoundedPermits` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_InvalidBoundedPermits (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_InvalidBoundedPermits) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("permits", TsLean.Oracle.encNum x.permits)] ++ [("_tag", TsLean.Oracle.encStr x._tag)])
  /-- `{rec}` → `InvalidBoundedPermits`: declared fields only, required fields present. -/
  def dec_Record_InvalidBoundedPermits (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_InvalidBoundedPermits := do
    let fields ← TsLean.Oracle.recFields ["permits", "_tag"] v
    let f0 ← TsLean.Oracle.reqField fields "permits" TsLean.Oracle.decNum
    let f1 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "InvalidBoundedPermits")
    pure ({ permits := f0, _tag := f1 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_InvalidBoundedPermits)
  /-- `Allow` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Allow (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_Allow) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("subjectId", TsLean.Oracle.encStr x.subjectId)] ++ [("durationMillis", TsLean.Oracle.encNum x.durationMillis)] ++ [("_tag", TsLean.Oracle.encStr x._tag)])
  /-- `{rec}` → `Allow`: declared fields only, required fields present. -/
  def dec_Record_Allow (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_Allow := do
    let fields ← TsLean.Oracle.recFields ["subjectId", "durationMillis", "_tag"] v
    let f0 ← TsLean.Oracle.reqField fields "subjectId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "durationMillis" TsLean.Oracle.decNum
    let f2 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "Allow")
    pure ({ subjectId := f0, durationMillis := f1, _tag := f2 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_Allow)
  /-- `Deny` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Deny (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_Deny) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("subjectId", TsLean.Oracle.encStr x.subjectId)] ++ [("reason", TsLean.Oracle.encStr x.reason)] ++ [("_tag", TsLean.Oracle.encStr x._tag)])
  /-- `{rec}` → `Deny`: declared fields only, required fields present. -/
  def dec_Record_Deny (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_Deny := do
    let fields ← TsLean.Oracle.recFields ["subjectId", "reason", "_tag"] v
    let f0 ← TsLean.Oracle.reqField fields "subjectId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "reason" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "Deny")
    pure ({ subjectId := f0, reason := f1, _tag := f2 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_Deny)
  /-- `Trace` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Trace (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_Trace) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("policyTag", TsLean.Oracle.encStr x.policyTag)] ++ [("label", TsLean.Oracle.encStr x.label)])
  /-- `{rec}` → `Trace`: declared fields only, required fields present. -/
  def dec_Record_Trace (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_Trace := do
    let fields ← TsLean.Oracle.recFields ["policyTag", "label"] v
    let f0 ← TsLean.Oracle.reqField fields "policyTag" (TsLean.Oracle.decEnum ["Allow", "Deny"])
    let f1 ← TsLean.Oracle.reqField fields "label" TsLean.Oracle.decStr
    pure ({ policyTag := f0, label := f1 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_Trace)
  /-- `StampInput` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_StampInput (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_StampInput) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("subjectId", TsLean.Oracle.encStr x.subjectId)] ++ [("event", TsLean.Oracle.encStr x.event)])
  /-- `{rec}` → `StampInput`: declared fields only, required fields present. -/
  def dec_Record_StampInput (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_StampInput := do
    let fields ← TsLean.Oracle.recFields ["subjectId", "event"] v
    let f0 ← TsLean.Oracle.reqField fields "subjectId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "event" TsLean.Oracle.decStr
    pure ({ subjectId := f0, event := f1 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_StampInput)
  /-- `Stamp` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Stamp (x : TsLeanCorpus.Apps.TaggedDataUnion.Record_Stamp) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("subjectId", TsLean.Oracle.encStr x.subjectId)] ++ [("event", TsLean.Oracle.encStr x.event)])
  /-- `{rec}` → `Stamp`: declared fields only, required fields present. -/
  def dec_Record_Stamp (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.TaggedDataUnion.Record_Stamp := do
    let fields ← TsLean.Oracle.recFields ["subjectId", "event"] v
    let f0 ← TsLean.Oracle.reqField fields "subjectId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "event" TsLean.Oracle.decStr
    pure ({ subjectId := f0, event := f1 } : TsLeanCorpus.Apps.TaggedDataUnion.Record_Stamp)
end TsLeanCorpus.Apps.TaggedDataUnion.Codec

namespace TsLeanCorpus.Apps.TaggedDataUnion
-- generated from apps/tagged-data-union.ts — do not edit
def errorCode {ε : Type} (self : TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError) : TsLean.JsResult ε TsLean.JsString :=
  do
    let switch_1 := (TsLeanCorpus.Apps.TaggedDataUnion.Union_QadiError.tsTag self)
    if (switch_1 == (TsLean.JsString.ofUtf16 "MissingResource")) then
      return (TsLean.JsString.ofUtf16 "ACL001")
    else if (switch_1 == (TsLean.JsString.ofUtf16 "CircularRoleInheritance")) then
      return (TsLean.JsString.ofUtf16 "ACL002")
    else if (switch_1 == (TsLean.JsString.ofUtf16 "InvalidBoundedPermits")) then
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
