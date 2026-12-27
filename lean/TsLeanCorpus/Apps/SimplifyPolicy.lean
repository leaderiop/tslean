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

namespace TsLeanCorpus.Apps.SimplifyPolicy.Codec
  -- codecs of apps/simplify-policy.ts's records and unions (T-VAL-05) — do not edit
  /-- `PolicyHasPermission` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_PolicyHasPermission (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasPermission) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("label", TsLean.Oracle.encStr x.label)])
  /-- `{rec}` → `PolicyHasPermission`: declared fields only, required fields present. -/
  def dec_Record_PolicyHasPermission (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasPermission := do
    let fields ← TsLean.Oracle.recFields ["label"] v
    let f0 ← TsLean.Oracle.reqField fields "label" TsLean.Oracle.decStr
    pure ({ label := f0 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasPermission)
  /-- `PolicyHasPermission` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_PolicyHasPermission (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasPermission) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "HasPermission"))] ++ [("label", TsLean.Oracle.encStr x.label)])
  /-- `PolicyHasRole` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_PolicyHasRole (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasRole) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("label", TsLean.Oracle.encStr x.label)])
  /-- `{rec}` → `PolicyHasRole`: declared fields only, required fields present. -/
  def dec_Record_PolicyHasRole (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasRole := do
    let fields ← TsLean.Oracle.recFields ["label"] v
    let f0 ← TsLean.Oracle.reqField fields "label" TsLean.Oracle.decStr
    pure ({ label := f0 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasRole)
  /-- `PolicyHasRole` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_PolicyHasRole (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyHasRole) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "HasRole"))] ++ [("label", TsLean.Oracle.encStr x.label)])
  mutual
    /-- `PolicyAllOf` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PolicyAllOf (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAllOf) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("policies", (TsLean.Oracle.encList TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Union_Policy) x.policies)] ++ [("fieldStrategy", TsLean.Oracle.encStr x.fieldStrategy)])
    /-- `{rec}` → `PolicyAllOf`: declared fields only, required fields present. -/
    partial def dec_Record_PolicyAllOf (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAllOf := do
      let fields ← TsLean.Oracle.recFields ["policies", "fieldStrategy"] v
      let f0 ← TsLean.Oracle.reqField fields "policies" (TsLean.Oracle.decList TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Union_Policy)
      let f1 ← TsLean.Oracle.reqField fields "fieldStrategy" (TsLean.Oracle.decEnum ["First", "Intersection", "Union"])
      pure ({ policies := f0, fieldStrategy := f1 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAllOf)
    /-- `PolicyAllOf` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
    partial def encS_Record_PolicyAllOf (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAllOf) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "AllOf"))] ++ [("policies", (TsLean.Oracle.encList TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Union_Policy) x.policies)] ++ [("fieldStrategy", TsLean.Oracle.encStr x.fieldStrategy)])
    /-- `PolicyAnyOf` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PolicyAnyOf (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAnyOf) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("policies", (TsLean.Oracle.encList TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Union_Policy) x.policies)] ++ [("fieldStrategy", TsLean.Oracle.encStr x.fieldStrategy)])
    /-- `{rec}` → `PolicyAnyOf`: declared fields only, required fields present. -/
    partial def dec_Record_PolicyAnyOf (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAnyOf := do
      let fields ← TsLean.Oracle.recFields ["policies", "fieldStrategy"] v
      let f0 ← TsLean.Oracle.reqField fields "policies" (TsLean.Oracle.decList TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Union_Policy)
      let f1 ← TsLean.Oracle.reqField fields "fieldStrategy" (TsLean.Oracle.decEnum ["First", "Intersection", "Union"])
      pure ({ policies := f0, fieldStrategy := f1 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAnyOf)
    /-- `PolicyAnyOf` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
    partial def encS_Record_PolicyAnyOf (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAnyOf) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "AnyOf"))] ++ [("policies", (TsLean.Oracle.encList TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Union_Policy) x.policies)] ++ [("fieldStrategy", TsLean.Oracle.encStr x.fieldStrategy)])
    /-- `PolicyRules` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PolicyRules (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRules) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("rules", (TsLean.Oracle.encList TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Record_PolicyRule) x.rules)] ++ [("combining", TsLean.Oracle.encStr x.combining)])
    /-- `{rec}` → `PolicyRules`: declared fields only, required fields present. -/
    partial def dec_Record_PolicyRules (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRules := do
      let fields ← TsLean.Oracle.recFields ["rules", "combining"] v
      let f0 ← TsLean.Oracle.reqField fields "rules" (TsLean.Oracle.decList TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Record_PolicyRule)
      let f1 ← TsLean.Oracle.reqField fields "combining" (TsLean.Oracle.decEnum ["DenyOverrides", "FirstApplicable"])
      pure ({ rules := f0, combining := f1 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRules)
    /-- `PolicyRules` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
    partial def encS_Record_PolicyRules (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRules) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Rules"))] ++ [("rules", (TsLean.Oracle.encList TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Record_PolicyRule) x.rules)] ++ [("combining", TsLean.Oracle.encStr x.combining)])
    /-- `PolicyNot` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PolicyNot (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyNot) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("policy", TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Union_Policy x.policy)])
    /-- `{rec}` → `PolicyNot`: declared fields only, required fields present. -/
    partial def dec_Record_PolicyNot (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyNot := do
      let fields ← TsLean.Oracle.recFields ["policy"] v
      let f0 ← TsLean.Oracle.reqField fields "policy" TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Union_Policy
      pure ({ policy := f0 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyNot)
    /-- `PolicyNot` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
    partial def encS_Record_PolicyNot (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyNot) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Not"))] ++ [("policy", TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Union_Policy x.policy)])
    /-- `PolicyObliged` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PolicyObliged (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyObliged) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("obligation", TsLean.Oracle.encStr x.obligation)] ++ [("policy", TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Union_Policy x.policy)])
    /-- `{rec}` → `PolicyObliged`: declared fields only, required fields present. -/
    partial def dec_Record_PolicyObliged (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyObliged := do
      let fields ← TsLean.Oracle.recFields ["obligation", "policy"] v
      let f0 ← TsLean.Oracle.reqField fields "obligation" TsLean.Oracle.decStr
      let f1 ← TsLean.Oracle.reqField fields "policy" TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Union_Policy
      pure ({ obligation := f0, policy := f1 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyObliged)
    /-- `PolicyObliged` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
    partial def encS_Record_PolicyObliged (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyObliged) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Obliged"))] ++ [("obligation", TsLean.Oracle.encStr x.obligation)] ++ [("policy", TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Union_Policy x.policy)])
    /-- `PolicyLabeled` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PolicyLabeled (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyLabeled) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("label", TsLean.Oracle.encStr x.label)] ++ [("policy", TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Union_Policy x.policy)])
    /-- `{rec}` → `PolicyLabeled`: declared fields only, required fields present. -/
    partial def dec_Record_PolicyLabeled (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyLabeled := do
      let fields ← TsLean.Oracle.recFields ["label", "policy"] v
      let f0 ← TsLean.Oracle.reqField fields "label" TsLean.Oracle.decStr
      let f1 ← TsLean.Oracle.reqField fields "policy" TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Union_Policy
      pure ({ label := f0, policy := f1 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyLabeled)
    /-- `PolicyLabeled` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
    partial def encS_Record_PolicyLabeled (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyLabeled) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Labeled"))] ++ [("label", TsLean.Oracle.encStr x.label)] ++ [("policy", TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Union_Policy x.policy)])
    /-- `Policy` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/
    partial def enc_Union_Policy : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → TsLean.TslValue
      | .HasPermission r => TsLean.TslValue.variant "HasPermission" (TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Record_PolicyHasPermission r)
      | .HasRole r => TsLean.TslValue.variant "HasRole" (TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Record_PolicyHasRole r)
      | .AllOf r => TsLean.TslValue.variant "AllOf" (TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Record_PolicyAllOf r)
      | .AnyOf r => TsLean.TslValue.variant "AnyOf" (TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Record_PolicyAnyOf r)
      | .Rules r => TsLean.TslValue.variant "Rules" (TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Record_PolicyRules r)
      | .Not r => TsLean.TslValue.variant "Not" (TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Record_PolicyNot r)
      | .Obliged r => TsLean.TslValue.variant "Obliged" (TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Record_PolicyObliged r)
      | .Labeled r => TsLean.TslValue.variant "Labeled" (TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Record_PolicyLabeled r)
    /-- `{variant}` → `Policy`: an undeclared tag is malformed. -/
    partial def dec_Union_Policy (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy :=
      match v with
      | .variant "HasPermission" r => TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.HasPermission <$> TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Record_PolicyHasPermission r
      | .variant "HasRole" r => TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.HasRole <$> TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Record_PolicyHasRole r
      | .variant "AllOf" r => TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.AllOf <$> TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Record_PolicyAllOf r
      | .variant "AnyOf" r => TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.AnyOf <$> TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Record_PolicyAnyOf r
      | .variant "Rules" r => TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Rules <$> TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Record_PolicyRules r
      | .variant "Not" r => TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Not <$> TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Record_PolicyNot r
      | .variant "Obliged" r => TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Obliged <$> TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Record_PolicyObliged r
      | .variant "Labeled" r => TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Labeled <$> TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Record_PolicyLabeled r
      | v => TsLean.Oracle.malformed "a variant of Policy" v
    /-- `Policy` → the structural encoding an unguided capture of the value gives: that of the variant's record, its tag included, no `{variant}` wrapper. -/
    partial def encS_Union_Policy : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy → TsLean.TslValue
      | .HasPermission r => TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Record_PolicyHasPermission r
      | .HasRole r => TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Record_PolicyHasRole r
      | .AllOf r => TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Record_PolicyAllOf r
      | .AnyOf r => TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Record_PolicyAnyOf r
      | .Rules r => TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Record_PolicyRules r
      | .Not r => TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Record_PolicyNot r
      | .Obliged r => TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Record_PolicyObliged r
      | .Labeled r => TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Record_PolicyLabeled r
    /-- `PolicyRule` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PolicyRule (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRule) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("condition", TsLeanCorpus.Apps.SimplifyPolicy.Codec.enc_Union_Policy x.condition)] ++ [("effect", TsLean.Oracle.encStr x.effect)])
    /-- `{rec}` → `PolicyRule`: declared fields only, required fields present. -/
    partial def dec_Record_PolicyRule (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRule := do
      let fields ← TsLean.Oracle.recFields ["condition", "effect"] v
      let f0 ← TsLean.Oracle.reqField fields "condition" TsLeanCorpus.Apps.SimplifyPolicy.Codec.dec_Union_Policy
      let f1 ← TsLean.Oracle.reqField fields "effect" (TsLean.Oracle.decEnum ["Allow", "Deny"])
      pure ({ condition := f0, effect := f1 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRule)
    /-- `PolicyRule` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
    partial def encS_Record_PolicyRule (x : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRule) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("condition", TsLeanCorpus.Apps.SimplifyPolicy.Codec.encS_Union_Policy x.condition)] ++ [("effect", TsLean.Oracle.encStr x.effect)])
  end
end TsLeanCorpus.Apps.SimplifyPolicy.Codec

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
    let switch_11 := (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsTag policy)
    let sel_44 ← _root_.List.findSomeM? (fun x => x ()) [
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "HasPermission")) then some 0 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "HasRole")) then some 1 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "Not")) then some 2 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "Labeled")) then some 3 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "Obliged")) then some 4 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "Rules")) then some 5 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "AllOf")) then some 6 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "AnyOf")) then some 7 else none)]
    match sel_44 with
    | some 0 =>
        let policy_HasPermission_12 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_HasPermission policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.HasPermission policy_HasPermission_12)
    | some 1 =>
        let policy_HasRole_13 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_HasRole policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.HasRole policy_HasRole_13)
    | some 2 =>
        let policy_Not_14 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Not policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let simplify_15 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify policy_Not_14.policy
        return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Not ({ policy := simplify_15 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyNot))
    | some 3 =>
        let policy_Labeled_16 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Labeled policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let policy_Labeled_17 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Labeled policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let simplify_18 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify policy_Labeled_17.policy
        return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Labeled ({ label := policy_Labeled_16.label, policy := simplify_18 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyLabeled))
    | some 4 =>
        let policy_Obliged_19 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Obliged policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let policy_Obliged_20 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Obliged policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let simplify_21 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify policy_Obliged_20.policy
        return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Obliged ({ obligation := policy_Obliged_19.obligation, policy := simplify_21 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyObliged))
    | some 5 =>
        let policy_Rules_22 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Rules policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let mapM_24 ← TsLean.Array.mapM (fun (rule : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRule) => do
            let simplify_23 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify rule.condition
            pure ({ rule with condition := simplify_23 } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRule)) policy_Rules_22.rules
        let rules := mapM_24
        let policy_Rules_25 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_Rules policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        return (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.Rules ({ rules := rules, combining := policy_Rules_25.combining } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyRules))
    | some 6 =>
        let policy_AllOf_26 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AllOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let mapM_28 ← TsLean.Array.mapM (fun (child : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) => do
            let simplify_27 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify child
            pure simplify_27) policy_AllOf_26.policies
        let simplified := mapM_28
        let policy_AllOf_29 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AllOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let flattenAllOf_30 ← TsLeanCorpus.Apps.SimplifyPolicy.flattenAllOf simplified policy_AllOf_29.fieldStrategy
        let flattened := flattenAllOf_30
        let eq_31 ← TsLean.JsNum.strictEq (TsLean.Array.length flattened) (TsLean.JsNum.int 1)
        let cond_34 ← if eq_31 then do
            let nonNull_32 ← (TsLean.Array.getIndex flattened (TsLean.JsNum.int 0)).getDM (TsLean.failModel TsLean.ModelError.unsupported)
            -- assumeCast a:nonNull.1
            pure nonNull_32
          else do
            let policy_AllOf_33 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AllOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
            pure (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.AllOf ({ policies := flattened, fieldStrategy := policy_AllOf_33.fieldStrategy } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAllOf))
        return cond_34
    | some 7 =>
        let policy_AnyOf_35 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AnyOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let mapM_37 ← TsLean.Array.mapM (fun (child : TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy) => do
            let simplify_36 ← TsLeanCorpus.Apps.SimplifyPolicy.simplify child
            pure simplify_36) policy_AnyOf_35.policies
        let simplified := mapM_37
        let policy_AnyOf_38 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AnyOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let flattenAnyOf_39 ← TsLeanCorpus.Apps.SimplifyPolicy.flattenAnyOf simplified policy_AnyOf_38.fieldStrategy
        let flattened := flattenAnyOf_39
        let eq_40 ← TsLean.JsNum.strictEq (TsLean.Array.length flattened) (TsLean.JsNum.int 1)
        let cond_43 ← if eq_40 then do
            let nonNull_41 ← (TsLean.Array.getIndex flattened (TsLean.JsNum.int 0)).getDM (TsLean.failModel TsLean.ModelError.unsupported)
            -- assumeCast a:nonNull.2
            pure nonNull_41
          else do
            let policy_AnyOf_42 ← (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.tsAs_AnyOf policy).getDM (TsLean.failModel TsLean.ModelError.unsupported)
            pure (TsLeanCorpus.Apps.SimplifyPolicy.Union_Policy.AnyOf ({ policies := flattened, fieldStrategy := policy_AnyOf_42.fieldStrategy } : TsLeanCorpus.Apps.SimplifyPolicy.Record_PolicyAnyOf))
        return cond_43
    | _ =>
        pure ()
    TsLean.failModel TsLean.ModelError.unsupported
partial_fixpoint
end TsLeanCorpus.Apps.SimplifyPolicy

namespace TsLeanCorpus.Apps.SimplifyPolicy
-- extern signatures for apps/simplify-policy.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SimplifyPolicy
