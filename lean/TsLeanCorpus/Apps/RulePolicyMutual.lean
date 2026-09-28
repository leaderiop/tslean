import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.RulePolicyMutual
-- generated from apps/rule-policy-mutual.ts — do not edit
structure Record_Record_tagRole where
  _tag : TsLean.JsString
  role : TsLean.JsString
  deriving Repr, BEq
/-- `EnumDenyPermit`: a union of string literals (Deny | Permit). -/
abbrev Enum_EnumDenyPermit := TsLean.JsString
structure Record_Rule where
  effect : Enum_EnumDenyPermit
  deriving Repr, BEq
end TsLeanCorpus.Apps.RulePolicyMutual

namespace TsLeanCorpus.Apps.RulePolicyMutual
-- generated from apps/rule-policy-mutual.ts — do not edit
end TsLeanCorpus.Apps.RulePolicyMutual

namespace TsLeanCorpus.Apps.RulePolicyMutual
-- extern signatures for apps/rule-policy-mutual.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.RulePolicyMutual
