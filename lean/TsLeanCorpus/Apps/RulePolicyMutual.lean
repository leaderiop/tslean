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

namespace TsLeanCorpus.Apps.RulePolicyMutual.Codec
  -- codecs of apps/rule-policy-mutual.ts's records and unions (T-VAL-05) — do not edit
  /-- `PolicyHasRole` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_PolicyHasRole (x : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyHasRole) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("role", TsLean.Oracle.encStr x.role)])
  /-- `{rec}` → `PolicyHasRole`: declared fields only, required fields present. -/
  def dec_Record_PolicyHasRole (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyHasRole := do
    let fields ← TsLean.Oracle.recFields ["role"] v
    let f0 ← TsLean.Oracle.reqField fields "role" TsLean.Oracle.decStr
    pure ({ role := f0 } : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyHasRole)
  /-- `PolicyHasRole` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_PolicyHasRole (x : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyHasRole) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "HasRole"))] ++ [("role", TsLean.Oracle.encStr x.role)])
  mutual
    /-- `PolicyNot` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PolicyNot (x : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyNot) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("policy", TsLeanCorpus.Apps.RulePolicyMutual.Codec.enc_Union_Policy x.policy)])
    /-- `{rec}` → `PolicyNot`: declared fields only, required fields present. -/
    partial def dec_Record_PolicyNot (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyNot := do
      let fields ← TsLean.Oracle.recFields ["policy"] v
      let f0 ← TsLean.Oracle.reqField fields "policy" TsLeanCorpus.Apps.RulePolicyMutual.Codec.dec_Union_Policy
      pure ({ policy := f0 } : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyNot)
    /-- `PolicyNot` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
    partial def encS_Record_PolicyNot (x : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyNot) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Not"))] ++ [("policy", TsLeanCorpus.Apps.RulePolicyMutual.Codec.encS_Union_Policy x.policy)])
    /-- `PolicyAllOf` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PolicyAllOf (x : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyAllOf) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("policies", (TsLean.Oracle.encList TsLeanCorpus.Apps.RulePolicyMutual.Codec.enc_Union_Policy) x.policies)])
    /-- `{rec}` → `PolicyAllOf`: declared fields only, required fields present. -/
    partial def dec_Record_PolicyAllOf (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyAllOf := do
      let fields ← TsLean.Oracle.recFields ["policies"] v
      let f0 ← TsLean.Oracle.reqField fields "policies" (TsLean.Oracle.decList TsLeanCorpus.Apps.RulePolicyMutual.Codec.dec_Union_Policy)
      pure ({ policies := f0 } : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyAllOf)
    /-- `PolicyAllOf` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
    partial def encS_Record_PolicyAllOf (x : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyAllOf) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "AllOf"))] ++ [("policies", (TsLean.Oracle.encList TsLeanCorpus.Apps.RulePolicyMutual.Codec.encS_Union_Policy) x.policies)])
    /-- `PolicyRules` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PolicyRules (x : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyRules) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("rules", (TsLean.Oracle.encList TsLeanCorpus.Apps.RulePolicyMutual.Codec.enc_Record_Rule) x.rules)])
    /-- `{rec}` → `PolicyRules`: declared fields only, required fields present. -/
    partial def dec_Record_PolicyRules (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyRules := do
      let fields ← TsLean.Oracle.recFields ["rules"] v
      let f0 ← TsLean.Oracle.reqField fields "rules" (TsLean.Oracle.decList TsLeanCorpus.Apps.RulePolicyMutual.Codec.dec_Record_Rule)
      pure ({ rules := f0 } : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyRules)
    /-- `PolicyRules` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
    partial def encS_Record_PolicyRules (x : TsLeanCorpus.Apps.RulePolicyMutual.Record_PolicyRules) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Rules"))] ++ [("rules", (TsLean.Oracle.encList TsLeanCorpus.Apps.RulePolicyMutual.Codec.encS_Record_Rule) x.rules)])
    /-- `Policy` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/
    partial def enc_Union_Policy : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy → TsLean.TslValue
      | .HasRole r => TsLean.TslValue.variant "HasRole" (TsLeanCorpus.Apps.RulePolicyMutual.Codec.enc_Record_PolicyHasRole r)
      | .Not r => TsLean.TslValue.variant "Not" (TsLeanCorpus.Apps.RulePolicyMutual.Codec.enc_Record_PolicyNot r)
      | .AllOf r => TsLean.TslValue.variant "AllOf" (TsLeanCorpus.Apps.RulePolicyMutual.Codec.enc_Record_PolicyAllOf r)
      | .Rules r => TsLean.TslValue.variant "Rules" (TsLeanCorpus.Apps.RulePolicyMutual.Codec.enc_Record_PolicyRules r)
    /-- `{variant}` → `Policy`: an undeclared tag is malformed. -/
    partial def dec_Union_Policy (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy :=
      match v with
      | .variant "HasRole" r => TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy.HasRole <$> TsLeanCorpus.Apps.RulePolicyMutual.Codec.dec_Record_PolicyHasRole r
      | .variant "Not" r => TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy.Not <$> TsLeanCorpus.Apps.RulePolicyMutual.Codec.dec_Record_PolicyNot r
      | .variant "AllOf" r => TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy.AllOf <$> TsLeanCorpus.Apps.RulePolicyMutual.Codec.dec_Record_PolicyAllOf r
      | .variant "Rules" r => TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy.Rules <$> TsLeanCorpus.Apps.RulePolicyMutual.Codec.dec_Record_PolicyRules r
      | v => TsLean.Oracle.malformed "a variant of Policy" v
    /-- `Policy` → the structural encoding an unguided capture of the value gives: that of the variant's record, its tag included, no `{variant}` wrapper. -/
    partial def encS_Union_Policy : TsLeanCorpus.Apps.RulePolicyMutual.Union_Policy → TsLean.TslValue
      | .HasRole r => TsLeanCorpus.Apps.RulePolicyMutual.Codec.encS_Record_PolicyHasRole r
      | .Not r => TsLeanCorpus.Apps.RulePolicyMutual.Codec.encS_Record_PolicyNot r
      | .AllOf r => TsLeanCorpus.Apps.RulePolicyMutual.Codec.encS_Record_PolicyAllOf r
      | .Rules r => TsLeanCorpus.Apps.RulePolicyMutual.Codec.encS_Record_PolicyRules r
    /-- `Rule` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_Rule (x : TsLeanCorpus.Apps.RulePolicyMutual.Record_Rule) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("condition", TsLeanCorpus.Apps.RulePolicyMutual.Codec.enc_Union_Policy x.condition)] ++ [("effect", TsLean.Oracle.encStr x.effect)])
    /-- `{rec}` → `Rule`: declared fields only, required fields present. -/
    partial def dec_Record_Rule (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.RulePolicyMutual.Record_Rule := do
      let fields ← TsLean.Oracle.recFields ["condition", "effect"] v
      let f0 ← TsLean.Oracle.reqField fields "condition" TsLeanCorpus.Apps.RulePolicyMutual.Codec.dec_Union_Policy
      let f1 ← TsLean.Oracle.reqField fields "effect" (TsLean.Oracle.decEnum ["Deny", "Permit"])
      pure ({ condition := f0, effect := f1 } : TsLeanCorpus.Apps.RulePolicyMutual.Record_Rule)
    /-- `Rule` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
    partial def encS_Record_Rule (x : TsLeanCorpus.Apps.RulePolicyMutual.Record_Rule) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("condition", TsLeanCorpus.Apps.RulePolicyMutual.Codec.encS_Union_Policy x.condition)] ++ [("effect", TsLean.Oracle.encStr x.effect)])
  end
end TsLeanCorpus.Apps.RulePolicyMutual.Codec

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
