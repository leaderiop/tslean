import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.TaggedDataUnion
-- generated from apps/tagged-data-union.ts — do not edit
/-- `Record`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_Record := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `EnumAllowDeny`: a union of string literals (Allow | Deny). -/
abbrev Enum_EnumAllowDeny := TsLean.JsString
/-- `RecordLabelPolicyTag`: the canonical shape `Shape_label_policyTag_24041c45` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordLabelPolicyTag := TsLeanCorpus.Shapes.Shape_label_policyTag_24041c45
/-- `Trace`: the canonical shape `Shape_label_policyTag_24041c45` (structural identity, T-P2-09-F4). -/
abbrev Record_Trace := TsLeanCorpus.Shapes.Shape_label_policyTag_24041c45
/-- `StampInput`: the canonical shape `Shape_event_subjectId_9273488c` (structural identity, T-P2-09-F4). -/
abbrev Record_StampInput := TsLeanCorpus.Shapes.Shape_event_subjectId_9273488c
end TsLeanCorpus.Apps.TaggedDataUnion

namespace TsLeanCorpus.Apps.TaggedDataUnion
-- generated from apps/tagged-data-union.ts — do not edit
def traceLabel {ε : Type} (self : Record_RecordLabelPolicyTag) : TsLean.JsResult ε TsLean.JsString :=
  do
    return self.label
def tracePolicyTag {ε : Type} (self : Record_RecordLabelPolicyTag) : TsLean.JsResult ε TsLean.JsString :=
  do
    return self.policyTag
end TsLeanCorpus.Apps.TaggedDataUnion

namespace TsLeanCorpus.Apps.TaggedDataUnion
-- extern signatures for apps/tagged-data-union.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.TaggedDataUnion
