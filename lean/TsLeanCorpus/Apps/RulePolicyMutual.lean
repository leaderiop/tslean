import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.RulePolicyMutual
-- generated from apps/rule-policy-mutual.ts — do not edit
/-- `EnumDenyPermit`: a union of string literals (Deny | Permit). -/
abbrev Enum_EnumDenyPermit := TsLean.JsString
/-- `PolicyHasRole`: the canonical shape `Shape_role_78e75285` (structural identity, T-P2-09-F4). -/
abbrev Record_PolicyHasRole := TsLeanCorpus.Shapes.Shape_role_78e75285
mutual
  structure Record_PolicyNot where
    policy : Union_Policy
  structure Record_PolicyAllOf where
    policies : (List Union_Policy)
  structure Record_PolicyRules where
    rules : (List Record_Rule)
  /-- `Policy`: tagged union (tag `_tag`), one constructor per variant (T-P0-29). -/
  inductive Union_Policy where
    | HasRole (v : Record_PolicyHasRole)
    | Not (v : Record_PolicyNot)
    | AllOf (v : Record_PolicyAllOf)
    | Rules (v : Record_PolicyRules)
  structure Record_Rule where
    condition : Union_Policy
    effect : Enum_EnumDenyPermit
end
def Union_Policy.tsTag : Union_Policy → TsLean.JsString
  | .HasRole _ => (TsLean.JsString.ofUtf16 "HasRole")
  | .Not _ => (TsLean.JsString.ofUtf16 "Not")
  | .AllOf _ => (TsLean.JsString.ofUtf16 "AllOf")
  | .Rules _ => (TsLean.JsString.ofUtf16 "Rules")
def Union_Policy.tsAs_HasRole : Union_Policy → Option Record_PolicyHasRole
  | .HasRole v => some v
  | _ => none
def Union_Policy.tsAs_Not : Union_Policy → Option Record_PolicyNot
  | .Not v => some v
  | _ => none
def Union_Policy.tsAs_AllOf : Union_Policy → Option Record_PolicyAllOf
  | .AllOf v => some v
  | _ => none
def Union_Policy.tsAs_Rules : Union_Policy → Option Record_PolicyRules
  | .Rules v => some v
  | _ => none
/-- `EnumAllOfHasRoleNotRules`: a union of string literals (AllOf | HasRole | Not | Rules). -/
abbrev Enum_EnumAllOfHasRoleNotRules := TsLean.JsString
end TsLeanCorpus.Apps.RulePolicyMutual

namespace TsLeanCorpus.Apps.RulePolicyMutual
-- generated from apps/rule-policy-mutual.ts — do not edit
def allOf {ε : Type} (policies : (List Union_Policy)) : TsLean.JsResult ε Union_Policy :=
  do
    return (Union_Policy.AllOf ({ policies := policies } : Record_PolicyAllOf))
def hasRole {ε : Type} (role : TsLean.JsString) : TsLean.JsResult ε Union_Policy :=
  do
    return (Union_Policy.HasRole ({ role := role } : Record_PolicyHasRole))
def isRules {ε : Type} (p : Union_Policy) : TsLean.JsResult ε Bool :=
  do
    if ((Union_Policy.tsTag p) == (TsLean.JsString.ofUtf16 "Rules")) then
      return true
    else
      return false
def makeRule {ε : Type} (condition : Union_Policy) (effect : Enum_EnumDenyPermit) : TsLean.JsResult ε Record_Rule :=
  do
    return ({ condition := condition, effect := effect } : Record_Rule)
def not {ε : Type} (policy : Union_Policy) : TsLean.JsResult ε Union_Policy :=
  do
    return (Union_Policy.Not ({ policy := policy } : Record_PolicyNot))
def ruleCount {ε : Type} (p : Union_Policy) : TsLean.JsResult ε TsLean.JsNum :=
  do
    if ((Union_Policy.tsTag p) == (TsLean.JsString.ofUtf16 "Rules")) then
      let p_Rules_1 ← (Union_Policy.tsAs_Rules p).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (TsLean.Array.length p_Rules_1.rules)
    else
      return (TsLean.JsNum.int 0)
def ruleEffect {ε : Type} (r : Record_Rule) : TsLean.JsResult ε Enum_EnumDenyPermit :=
  do
    return r.effect
def rules {ε : Type} (rs : (List Record_Rule)) : TsLean.JsResult ε Union_Policy :=
  do
    return (Union_Policy.Rules ({ rules := rs } : Record_PolicyRules))
end TsLeanCorpus.Apps.RulePolicyMutual

namespace TsLeanCorpus.Apps.RulePolicyMutual
-- extern signatures for apps/rule-policy-mutual.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.RulePolicyMutual
