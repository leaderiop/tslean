import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- generated from apps/policy-field-options.ts — do not edit
/-- `RecordFields`: the canonical shape `Shape_fields_1c7206da` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFields := TsLeanCorpus.Shapes.Shape_fields_1c7206da
/-- `Record_tagFieldsRole`: the canonical shape `Shape_tag_fields_role_d716c316` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagFieldsRole := TsLeanCorpus.Shapes.Shape_tag_fields_role_d716c316
/-- `FieldOptions`: the canonical shape `Shape_fields_1c7206da` (structural identity, T-P2-09-F4). -/
abbrev Record_FieldOptions := TsLeanCorpus.Shapes.Shape_fields_1c7206da
/-- `RolePolicy`: the canonical shape `Shape_tag_fields_role_d716c316` (structural identity, T-P2-09-F4). -/
abbrev Record_RolePolicy := TsLeanCorpus.Shapes.Shape_tag_fields_role_d716c316
end TsLeanCorpus.Apps.PolicyFieldOptions

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- generated from apps/policy-field-options.ts — do not edit
def fieldsKey {ε : Type} (fields : (Option (List TsLean.JsString))) : TsLean.JsResult ε Record_RecordFields :=
  do
    let cond_2 ← if (fields).isNone then do
        pure ({ fields := none } : Record_RecordFields)
      else do
        let fields_some_1 ← fields.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure ({ fields := (some fields_some_1) } : Record_RecordFields)
    return cond_2
def hasRole {ε : Type} (role : TsLean.JsString) (options : (Option Record_RecordFields)) : TsLean.JsResult ε Record_Record_tagFieldsRole :=
  do
    let fieldsKey_3 ← fieldsKey (Option.bind options (fun o => o.fields))
    return ({ fieldsKey_3 with _tag := (TsLean.JsString.ofUtf16 "HasRole"), role := role } : Record_Record_tagFieldsRole)
end TsLeanCorpus.Apps.PolicyFieldOptions

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- extern signatures for apps/policy-field-options.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyFieldOptions
