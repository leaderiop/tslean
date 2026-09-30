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
    policy : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy
  structure Record_PolicyAllOf where
    policies : (List TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy)
  structure Record_PolicyRules where
    rules : (List TsLeanCorpus.Apps.RulePolicyMutual.Record_Rule)
  /-- `Policy`: tagged union (tag `_tag`), one constructor per variant (T-P0-29). -/
  inductive Union_Policy where
    | HasRole (v : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyHasRole)
    | Not (v : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyNot)
    | AllOf (v : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyAllOf)
    | Rules (v : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyRules)
  structure Record_Rule where
    condition : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy
    effect : TsLeanCorpus.Apps.RulePolicyMutual.Enum_EnumDenyPermit
end
def Union_Policy.tsTag : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy → TsLean.JsString
  | .HasRole _ => (TsLean.JsString.ofUtf16 "HasRole")
  | .Not _ => (TsLean.JsString.ofUtf16 "Not")
  | .AllOf _ => (TsLean.JsString.ofUtf16 "AllOf")
  | .Rules _ => (TsLean.JsString.ofUtf16 "Rules")
def Union_Policy.tsAs_HasRole : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy → Option TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyHasRole
  | .HasRole v => some v
  | _ => none
def Union_Policy.tsAs_Not : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy → Option TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyNot
  | .Not v => some v
  | _ => none
def Union_Policy.tsAs_AllOf : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy → Option TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyAllOf
  | .AllOf v => some v
  | _ => none
def Union_Policy.tsAs_Rules : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy → Option TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyRules
  | .Rules v => some v
  | _ => none
/-- `EnumAllOfHasRoleNotRules`: a union of string literals (AllOf | HasRole | Not | Rules). -/
abbrev Enum_EnumAllOfHasRoleNotRules := TsLean.JsString
end TsLeanCorpus.Apps.RulePolicyMutual

namespace TsLeanCorpus.Apps.RulePolicyMutual
-- generated from apps/rule-policy-mutual.ts — do not edit
def allOf {ε : Type} (policies : (List TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy)) : TsLean.JsResult ε TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy :=
  do
    return (TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy.AllOf ({ policies := policies } : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyAllOf))
def hasRole {ε : Type} (role : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy :=
  do
    return (TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy.HasRole ({ role := role } : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyHasRole))
def isRules {ε : Type} (p : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy) : TsLean.JsResult ε Bool :=
  do
    if ((TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy.tsTag p) == (TsLean.JsString.ofUtf16 "Rules")) then
      return true
    else
      return false
def makeRule {ε : Type} (condition : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy) (effect : TsLeanCorpus.Apps.RulePolicyMutual.Enum_EnumDenyPermit) : TsLean.JsResult ε TsLeanCorpus.Apps.RulePolicyMutual.Record_Rule :=
  do
    return ({ condition := condition, effect := effect } : TsLeanCorpus.Apps.RulePolicyMutual.Record_Rule)
def not {ε : Type} (policy : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy) : TsLean.JsResult ε TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy :=
  do
    return (TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy.Not ({ policy := policy } : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyNot))
def ruleCount {ε : Type} (p : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy) : TsLean.JsResult ε TsLean.JsNum :=
  do
    if ((TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy.tsTag p) == (TsLean.JsString.ofUtf16 "Rules")) then
      let p_Rules_1 ← (TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy.tsAs_Rules p).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (TsLean.Array.length p_Rules_1.rules)
    else
      return (TsLean.JsNum.int 0)
def ruleEffect {ε : Type} (r : TsLeanCorpus.Apps.RulePolicyMutual.Record_Rule) : TsLean.JsResult ε TsLeanCorpus.Apps.RulePolicyMutual.Enum_EnumDenyPermit :=
  do
    return r.effect
def rules {ε : Type} (rs : (List TsLeanCorpus.Apps.RulePolicyMutual.Record_Rule)) : TsLean.JsResult ε TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy :=
  do
    return (TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy.Rules ({ rules := rs } : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyRules))
end TsLeanCorpus.Apps.RulePolicyMutual

namespace TsLeanCorpus.Apps.RulePolicyMutual
-- extern signatures for apps/rule-policy-mutual.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.RulePolicyMutual
