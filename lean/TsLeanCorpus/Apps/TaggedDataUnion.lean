import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.TaggedDataUnion
-- generated from apps/tagged-data-union.ts — do not edit
structure Record_Record where
  unit : Unit := ()
  deriving Repr, BEq
/-- `EnumAllowDeny`: a union of string literals (Allow | Deny). -/
abbrev Enum_EnumAllowDeny := TsLean.JsString
structure Record_RecordLabelPolicyTag where
  policyTag : Enum_EnumAllowDeny
  label : TsLean.JsString
  deriving Repr, BEq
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
