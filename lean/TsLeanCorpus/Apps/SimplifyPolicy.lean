import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SimplifyPolicy
-- generated from apps/simplify-policy.ts — do not edit
/-- `EnumFirstIntersectionUnion`: a union of string literals (First | Intersection | Union). -/
abbrev Enum_EnumFirstIntersectionUnion := TsLean.JsString
/-- `EnumAllowDeny`: a union of string literals (Allow | Deny). -/
abbrev Enum_EnumAllowDeny := TsLean.JsString
/-- `PolicyRule`: the canonical shape `Shape_effect_4fe13642` (structural identity, T-P2-09-F4). -/
abbrev Record_PolicyRule := TsLeanCorpus.Shapes.Shape_effect_4fe13642
/-- `EnumDenyOverridesFirstApplicable`: a union of string literals (DenyOverrides | FirstApplicable). -/
abbrev Enum_EnumDenyOverridesFirstApplicable := TsLean.JsString
end TsLeanCorpus.Apps.SimplifyPolicy

namespace TsLeanCorpus.Apps.SimplifyPolicy
-- generated from apps/simplify-policy.ts — do not edit
end TsLeanCorpus.Apps.SimplifyPolicy

namespace TsLeanCorpus.Apps.SimplifyPolicy
-- extern signatures for apps/simplify-policy.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SimplifyPolicy
