import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SimplifyPolicy
-- generated from apps/simplify-policy.ts — do not edit
/-- `EnumFirstIntersectionUnion`: a union of string literals (First | Intersection | Union). -/
abbrev Enum_EnumFirstIntersectionUnion := TsLean.JsString
/-- `EnumDenyOverridesFirstApplicable`: a union of string literals (DenyOverrides | FirstApplicable). -/
abbrev Enum_EnumDenyOverridesFirstApplicable := TsLean.JsString
/-- `EnumAllowDeny`: a union of string literals (Allow | Deny). -/
abbrev Enum_EnumAllowDeny := TsLean.JsString
/-- `PolicyHasPermission`: the canonical shape `Shape_label_4db6d42f` (structural identity, T-P2-09-F4). -/
abbrev Record_PolicyHasPermission := TsLeanCorpus.Shapes.Shape_label_4db6d42f
/-- `PolicyHasRole`: the canonical shape `Shape_label_4db6d42f` (structural identity, T-P2-09-F4). -/
abbrev Record_PolicyHasRole := TsLeanCorpus.Shapes.Shape_label_4db6d42f
mutual
  structure Record_PolicyAllOf where
    policies : (List TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy)
    fieldStrategy : TsLeanCorpus.Apps.SimplifyPolicy.Enum_EnumFirstIntersectionUnion
  structure Record_PolicyAnyOf where
    policies : (List TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy)
    fieldStrategy : TsLeanCorpus.Apps.SimplifyPolicy.Enum_EnumFirstIntersectionUnion
  structure Record_PolicyRules where
    rules : (List TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRule)
    combining : TsLeanCorpus.Apps.SimplifyPolicy.Enum_EnumDenyOverridesFirstApplicable
  structure Record_PolicyNot where
    policy : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy
  structure Record_PolicyObliged where
    obligation : TsLean.JsString
    policy : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy
  structure Record_PolicyLabeled where
    label : TsLean.JsString
    policy : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy
  /-- `Policy`: tagged union (tag `_tag`), one constructor per variant (T-P0-29). -/
  inductive Union_Policy where
    | HasPermission (v : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasPermission)
    | HasRole (v : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasRole)
    | AllOf (v : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAllOf)
    | AnyOf (v : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAnyOf)
    | Rules (v : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRules)
    | Not (v : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyNot)
    | Obliged (v : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyObliged)
    | Labeled (v : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyLabeled)
  structure Record_PolicyRule where
    condition : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy
    effect : TsLeanCorpus.Apps.SimplifyPolicy.Enum_EnumAllowDeny
end
def Union_Policy.tsTag : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → TsLean.JsString
  | .HasPermission _ => (TsLean.JsString.ofUtf16 "HasPermission")
  | .HasRole _ => (TsLean.JsString.ofUtf16 "HasRole")
  | .AllOf _ => (TsLean.JsString.ofUtf16 "AllOf")
  | .AnyOf _ => (TsLean.JsString.ofUtf16 "AnyOf")
  | .Rules _ => (TsLean.JsString.ofUtf16 "Rules")
  | .Not _ => (TsLean.JsString.ofUtf16 "Not")
  | .Obliged _ => (TsLean.JsString.ofUtf16 "Obliged")
  | .Labeled _ => (TsLean.JsString.ofUtf16 "Labeled")
def Union_Policy.tsAs_HasPermission : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → Option TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasPermission
  | .HasPermission v => some v
  | _ => none
def Union_Policy.tsAs_HasRole : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → Option TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasRole
  | .HasRole v => some v
  | _ => none
def Union_Policy.tsAs_AllOf : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → Option TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAllOf
  | .AllOf v => some v
  | _ => none
def Union_Policy.tsAs_AnyOf : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → Option TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAnyOf
  | .AnyOf v => some v
  | _ => none
def Union_Policy.tsAs_Rules : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → Option TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRules
  | .Rules v => some v
  | _ => none
def Union_Policy.tsAs_Not : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → Option TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyNot
  | .Not v => some v
  | _ => none
def Union_Policy.tsAs_Obliged : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → Option TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyObliged
  | .Obliged v => some v
  | _ => none
def Union_Policy.tsAs_Labeled : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → Option TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyLabeled
  | .Labeled v => some v
  | _ => none
/-- `EnumAllOfAnyOfHasPermissionHasRoleLabeledNotObligedRules`: a union of string literals (AllOf | AnyOf | HasPermission | HasRole | Labeled | Not | Obliged | Rules). -/
abbrev Enum_EnumAllOfAnyOfHasPermissionHasRoleLabeledNotObligedRules := TsLean.JsString
end TsLeanCorpus.Apps.SimplifyPolicy

namespace TsLeanCorpus.Apps.SimplifyPolicy
-- generated from apps/simplify-policy.ts — do not edit
def flattenOneAllOf {ε : Type} (child : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) (fieldStrategy : TsLeanCorpus.Apps.SimplifyPolicy.Enum_EnumFirstIntersectionUnion) : TsLean.JsResult ε (List TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) :=
  do
    if ((TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsTag child) == (TsLean.JsString.ofUtf16 "AllOf")) then
      let child_AllOf_1 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AllOf child).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      if (child_AllOf_1.fieldStrategy == fieldStrategy) then
        let child_AllOf_2 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AllOf child).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        return child_AllOf_2.policies
      let child_AllOf_3 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AllOf child).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (_root_.List.map (fun x => (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.AllOf x)) (TsLean.List.ofArray [child_AllOf_3]))
    return (TsLean.List.ofArray [child])
def flattenAllOf {ε : Type} (policies : (List TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy)) (fieldStrategy : TsLeanCorpus.Apps.SimplifyPolicy.Enum_EnumFirstIntersectionUnion) : TsLean.JsResult ε (List TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) :=
  do
    let mapM_5 ← TsLean.Array.mapM (fun (child : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) => do
        let flattenOneAllOf_4 ← TsLeanCorpus.Apps.SimplifyPolicy.flattenOneAllOf child fieldStrategy
        pure flattenOneAllOf_4) policies
    return (TsLean.Array.flat mapM_5)
def flattenOneAnyOf {ε : Type} (child : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) (fieldStrategy : TsLeanCorpus.Apps.SimplifyPolicy.Enum_EnumFirstIntersectionUnion) : TsLean.JsResult ε (List TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) :=
  do
    if ((TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsTag child) == (TsLean.JsString.ofUtf16 "AnyOf")) then
      let child_AnyOf_6 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AnyOf child).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      if (child_AnyOf_6.fieldStrategy == fieldStrategy) then
        let child_AnyOf_7 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AnyOf child).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        return child_AnyOf_7.policies
      let child_AnyOf_8 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AnyOf child).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (_root_.List.map (fun x => (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.AnyOf x)) (TsLean.List.ofArray [child_AnyOf_8]))
    return (TsLean.List.ofArray [child])
def flattenAnyOf {ε : Type} (policies : (List TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy)) (fieldStrategy : TsLeanCorpus.Apps.SimplifyPolicy.Enum_EnumFirstIntersectionUnion) : TsLean.JsResult ε (List TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) :=
  do
    let mapM_10 ← TsLean.Array.mapM (fun (child : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) => do
        let flattenOneAnyOf_9 ← TsLeanCorpus.Apps.SimplifyPolicy.flattenOneAnyOf child fieldStrategy
        pure flattenOneAnyOf_9) policies
    return (TsLean.Array.flat mapM_10)
def simplify {ε : Type} (policy : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) : TsLean.JsResult ε TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy :=
  do
    if ((TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsTag policy) == (TsLean.JsString.ofUtf16 "HasPermission")) then
      let policy_HasPermission_11 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_HasPermission policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.HasPermission policy_HasPermission_11)
    else if ((TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsTag policy) == (TsLean.JsString.ofUtf16 "HasRole")) then
      let policy_HasRole_12 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_HasRole policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.HasRole policy_HasRole_12)
    else if ((TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsTag policy) == (TsLean.JsString.ofUtf16 "Not")) then
      let policy_Not_13 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Not policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let simplify_14 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify policy_Not_13.policy
      return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Not ({ policy := simplify_14 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyNot))
    else if ((TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsTag policy) == (TsLean.JsString.ofUtf16 "Labeled")) then
      let policy_Labeled_15 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Labeled policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let policy_Labeled_16 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Labeled policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let simplify_17 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify policy_Labeled_16.policy
      return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Labeled ({ label := policy_Labeled_15.label, policy := simplify_17 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyLabeled))
    else if ((TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsTag policy) == (TsLean.JsString.ofUtf16 "Obliged")) then
      let policy_Obliged_18 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Obliged policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let policy_Obliged_19 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Obliged policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let simplify_20 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify policy_Obliged_19.policy
      return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Obliged ({ obligation := policy_Obliged_18.obligation, policy := simplify_20 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyObliged))
    else if ((TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsTag policy) == (TsLean.JsString.ofUtf16 "Rules")) then
      let policy_Rules_21 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Rules policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let mapM_23 ← TsLean.Array.mapM (fun (rule : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRule) => do
          let simplify_22 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify rule.condition
          pure ({ rule with condition := simplify_22 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRule)) policy_Rules_21.rules
      let rules := mapM_23
      let policy_Rules_24 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Rules policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Rules ({ rules := rules, combining := policy_Rules_24.combining } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRules))
    else if ((TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsTag policy) == (TsLean.JsString.ofUtf16 "AllOf")) then
      let policy_AllOf_25 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AllOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let mapM_27 ← TsLean.Array.mapM (fun (child : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) => do
          let simplify_26 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify child
          pure simplify_26) policy_AllOf_25.policies
      let simplified := mapM_27
      let policy_AllOf_28 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AllOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let flattenAllOf_29 ← TsLeanCorpus.Apps.SimplifyPolicy.flattenAllOf simplified policy_AllOf_28.fieldStrategy
      let flattened := flattenAllOf_29
      let eq_30 ← TsLean.JsNum.strictEq (TsLean.Array.length flattened) (TsLean.JsNum.int 1)
      let cond_34 ← if eq_30 then do
          let idx_31 ← TsLean.Array.atIndex flattened (TsLean.JsNum.int 0)
          let idx_some_32 ← idx_31.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          pure idx_some_32
        else do
          let policy_AllOf_33 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AllOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
          pure (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.AllOf ({ policies := flattened, fieldStrategy := policy_AllOf_33.fieldStrategy } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAllOf))
      return cond_34
    else if ((TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsTag policy) == (TsLean.JsString.ofUtf16 "AnyOf")) then
      let policy_AnyOf_35 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AnyOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let mapM_37 ← TsLean.Array.mapM (fun (child : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) => do
          let simplify_36 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify child
          pure simplify_36) policy_AnyOf_35.policies
      let simplified := mapM_37
      let policy_AnyOf_38 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AnyOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let flattenAnyOf_39 ← TsLeanCorpus.Apps.SimplifyPolicy.flattenAnyOf simplified policy_AnyOf_38.fieldStrategy
      let flattened := flattenAnyOf_39
      let eq_40 ← TsLean.JsNum.strictEq (TsLean.Array.length flattened) (TsLean.JsNum.int 1)
      let cond_44 ← if eq_40 then do
          let idx_41 ← TsLean.Array.atIndex flattened (TsLean.JsNum.int 0)
          let idx_some_42 ← idx_41.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          pure idx_some_42
        else do
          let policy_AnyOf_43 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AnyOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
          pure (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.AnyOf ({ policies := flattened, fieldStrategy := policy_AnyOf_43.fieldStrategy } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAnyOf))
      return cond_44
    TsLean.failModel TsLean.ModelError.unsupported
partial_fixpoint
end TsLeanCorpus.Apps.SimplifyPolicy

namespace TsLeanCorpus.Apps.SimplifyPolicy
-- extern signatures for apps/simplify-policy.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SimplifyPolicy
