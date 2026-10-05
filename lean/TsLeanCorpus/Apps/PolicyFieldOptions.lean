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
/-- `RecordFields-f15a707a244b`: the canonical shape `Shape_fields_9e3e1efa` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFieldsᵤ002Df15a707a244b := TsLeanCorpus.Shapes.Shape_fields_9e3e1efa
end TsLeanCorpus.Apps.PolicyFieldOptions

namespace TsLeanCorpus.Apps.PolicyFieldOptions.Codec
  -- codecs of apps/policy-field-options.ts's records and unions (T-VAL-05) — do not edit
  /-- `FieldOptions` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_FieldOptions (x : TsLeanCorpus.Apps.PolicyFieldOptions.Record_FieldOptions) : TsLean.TslValue :=
    TsLean.TslValue.recV (TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `FieldOptions`: declared fields only, required fields present. -/
  def dec_Record_FieldOptions (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyFieldOptions.Record_FieldOptions := do
    let fields ← TsLean.Oracle.recFields ["fields"] v
    let f0 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ fields := f0 } : TsLeanCorpus.Apps.PolicyFieldOptions.Record_FieldOptions)
  /-- `RolePolicy` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RolePolicy (x : TsLeanCorpus.Apps.PolicyFieldOptions.Record_RolePolicy) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("role", TsLean.Oracle.encStr x.role)] ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `RolePolicy`: declared fields only, required fields present. -/
  def dec_Record_RolePolicy (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyFieldOptions.Record_RolePolicy := do
    let fields ← TsLean.Oracle.recFields ["_tag", "role", "fields"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "role" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ _tag := f0, role := f1, fields := f2 } : TsLeanCorpus.Apps.PolicyFieldOptions.Record_RolePolicy)
  /-- `RecordFields-f15a707a244b` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordFieldsᵤ002Df15a707a244b (x : TsLeanCorpus.Apps.PolicyFieldOptions.Record_RecordFieldsᵤ002Df15a707a244b) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("fields", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)])
  /-- `{rec}` → `RecordFields-f15a707a244b`: declared fields only, required fields present. -/
  def dec_Record_RecordFieldsᵤ002Df15a707a244b (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyFieldOptions.Record_RecordFieldsᵤ002Df15a707a244b := do
    let fields ← TsLean.Oracle.recFields ["fields"] v
    let f0 ← TsLean.Oracle.reqField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ fields := f0 } : TsLeanCorpus.Apps.PolicyFieldOptions.Record_RecordFieldsᵤ002Df15a707a244b)
end TsLeanCorpus.Apps.PolicyFieldOptions.Codec

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- generated from apps/policy-field-options.ts — do not edit
def fieldsKey {ε : Type} (fields : (Option (List TsLean.JsString))) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyFieldOptions.Record_FieldOptions :=
  do
    let cond_2 ← if (fields).isNone then do
        pure ({ fields := none } : TsLeanCorpus.Apps.PolicyFieldOptions.Record_FieldOptions)
      else do
        let fields_some_1 ← fields.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (let x := ({ fields := fields_some_1 } : TsLeanCorpus.Apps.PolicyFieldOptions.Record_RecordFieldsᵤ002Df15a707a244b); ({ fields := (some x.fields) } : TsLeanCorpus.Apps.PolicyFieldOptions.Record_FieldOptions))
    return cond_2
def hasRole {ε : Type} (role : TsLean.JsString) (options : (Option TsLeanCorpus.Apps.PolicyFieldOptions.Record_FieldOptions)) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyFieldOptions.Record_RolePolicy :=
  do
    let fieldsKey_3 ← TsLeanCorpus.Apps.PolicyFieldOptions.fieldsKey (_root_.Option.bind options (fun o => o.fields))
    return ({ fieldsKey_3 with _tag := (TsLean.JsString.ofUtf16 "HasRole"), role := role } : TsLeanCorpus.Apps.PolicyFieldOptions.Record_RolePolicy)
end TsLeanCorpus.Apps.PolicyFieldOptions

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- extern signatures for apps/policy-field-options.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyFieldOptions
