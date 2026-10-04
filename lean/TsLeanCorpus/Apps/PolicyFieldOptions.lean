import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- generated from apps/policy-field-options.ts — do not edit
/-- `FieldOptions`: the canonical shape `Shape_fields_1c7206da` (structural identity, T-P2-09-F4). -/
abbrev Record_FieldOptions := TsLeanCorpus.Shapes.Shape_fields_1c7206da
/-- `RolePolicy`: the canonical shape `Shape_tag_fields_role_d716c316` (structural identity, T-P2-09-F4). -/
abbrev Record_RolePolicy := TsLeanCorpus.Shapes.Shape_tag_fields_role_d716c316
/-- `RecordFields`: the canonical shape `Shape_fields_9e3e1efa` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFields := TsLeanCorpus.Shapes.Shape_fields_9e3e1efa
end TsLeanCorpus.Apps.PolicyFieldOptions

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- generated from apps/policy-field-options.ts — do not edit
def fieldsKey {ε : Type} (fields : (Option (List TsLean.JsString))) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyFieldOptions.Record_FieldOptions :=
  do
    let cond_2 ← if (fields).isNone then do
        pure ({ fields := none } : TsLeanCorpus.Apps.PolicyFieldOptions.Record_FieldOptions)
      else do
        let fields_some_1 ← fields.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (let x := ({ fields := fields_some_1 } : TsLeanCorpus.Apps.PolicyFieldOptions.Record_RecordFields); ({ fields := (some x.fields) } : TsLeanCorpus.Apps.PolicyFieldOptions.Record_FieldOptions))
    return cond_2
def hasRole {ε : Type} (role : TsLean.JsString) (options : (Option TsLeanCorpus.Apps.PolicyFieldOptions.Record_FieldOptions)) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyFieldOptions.Record_RolePolicy :=
  do
    let fieldsKey_3 ← TsLeanCorpus.Apps.PolicyFieldOptions.fieldsKey (_root_.Option.bind options (fun o => o.fields))
    return ({ fieldsKey_3 with _tag := (TsLean.JsString.ofUtf16 "HasRole"), role := role } : TsLeanCorpus.Apps.PolicyFieldOptions.Record_RolePolicy)
end TsLeanCorpus.Apps.PolicyFieldOptions

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- extern signatures for apps/policy-field-options.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyFieldOptions
