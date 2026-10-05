import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- generated from apps/policy-history-options.ts — do not edit
/-- `FieldOptions`: the canonical shape `Shape_fields_1c7206da` (structural identity, T-P2-09-F4). -/
abbrev Record_FieldOptions := TsLeanCorpus.Shapes.Shape_fields_1c7206da
/-- `EnumAnyResource`: a union of string literals (Any | Resource). -/
abbrev Enum_EnumAnyResource := TsLean.JsString
/-- `HistoryOptions`: the canonical shape `Shape_fields_scope_8cd0515e` (structural identity, T-P2-09-F4). -/
abbrev Record_HistoryOptions := TsLeanCorpus.Shapes.Shape_fields_scope_8cd0515e
/-- `HistoryPolicy`: the canonical shape `Shape_tag_event_fields_scope_3aaca488` (structural identity, T-P2-09-F4). -/
abbrev Record_HistoryPolicy := TsLeanCorpus.Shapes.Shape_tag_event_fields_scope_3aaca488
/-- `RecordFields-f15a707a244b`: the canonical shape `Shape_fields_9e3e1efa` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFieldsᵤ002Df15a707a244b := TsLeanCorpus.Shapes.Shape_fields_9e3e1efa
/-- `Record_tagEventFieldsScope-ef5e1012eff0`: the canonical shape `Shape_tag_event_fields_scope_3aaca488` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagEventFieldsScopeᵤ002Def5e1012eff0 := TsLeanCorpus.Shapes.Shape_tag_event_fields_scope_3aaca488
end TsLeanCorpus.Apps.PolicyHistoryOptions

namespace TsLeanCorpus.Apps.PolicyHistoryOptions.Codec
  -- codecs of apps/policy-history-options.ts's records and unions (T-VAL-05) — do not edit
  /-- `FieldOptions` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_FieldOptions (x : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_FieldOptions) : TsLean.TslValue :=
    TsLean.TslValue.recV (TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `FieldOptions`: declared fields only, required fields present. -/
  def dec_Record_FieldOptions (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyHistoryOptions.Record_FieldOptions := do
    let fields ← TsLean.Oracle.recFields ["fields"] v
    let f0 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ fields := f0 } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_FieldOptions)
  /-- `HistoryOptions` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_HistoryOptions (x : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_HistoryOptions) : TsLean.TslValue :=
    TsLean.TslValue.recV (TsLean.Oracle.optEnc "scope" TsLean.Oracle.encStr x.scope ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `HistoryOptions`: declared fields only, required fields present. -/
  def dec_Record_HistoryOptions (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyHistoryOptions.Record_HistoryOptions := do
    let fields ← TsLean.Oracle.recFields ["scope", "fields"] v
    let f0 ← TsLean.Oracle.optField fields "scope" (TsLean.Oracle.decEnum ["Any", "Resource"])
    let f1 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ scope := f0, fields := f1 } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_HistoryOptions)
  /-- `HistoryPolicy` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_HistoryPolicy (x : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_HistoryPolicy) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("event", TsLean.Oracle.encStr x.event)] ++ [("scope", TsLean.Oracle.encStr x.scope)] ++ TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `HistoryPolicy`: declared fields only, required fields present. -/
  def dec_Record_HistoryPolicy (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyHistoryOptions.Record_HistoryPolicy := do
    let fields ← TsLean.Oracle.recFields ["_tag", "event", "scope", "fields"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "event" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.reqField fields "scope" TsLean.Oracle.decStr
    let f3 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ _tag := f0, event := f1, scope := f2, fields := f3 } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_HistoryPolicy)
  /-- `RecordFields-f15a707a244b` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordFieldsᵤ002Df15a707a244b (x : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_RecordFieldsᵤ002Df15a707a244b) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("fields", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)])
  /-- `{rec}` → `RecordFields-f15a707a244b`: declared fields only, required fields present. -/
  def dec_Record_RecordFieldsᵤ002Df15a707a244b (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyHistoryOptions.Record_RecordFieldsᵤ002Df15a707a244b := do
    let fields ← TsLean.Oracle.recFields ["fields"] v
    let f0 ← TsLean.Oracle.reqField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ fields := f0 } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_RecordFieldsᵤ002Df15a707a244b)
  /-- `Record_tagEventFieldsScope-ef5e1012eff0` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagEventFieldsScopeᵤ002Def5e1012eff0 (x : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_Record_tagEventFieldsScopeᵤ002Def5e1012eff0) : TsLean.TslValue :=
    TsLean.TslValue.recV (TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields ++ [("_tag", TsLean.Oracle.encStr x._tag)] ++ [("event", TsLean.Oracle.encStr x.event)] ++ [("scope", TsLean.Oracle.encStr x.scope)])
  /-- `{rec}` → `Record_tagEventFieldsScope-ef5e1012eff0`: declared fields only, required fields present. -/
  def dec_Record_Record_tagEventFieldsScopeᵤ002Def5e1012eff0 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyHistoryOptions.Record_Record_tagEventFieldsScopeᵤ002Def5e1012eff0 := do
    let fields ← TsLean.Oracle.recFields ["fields", "_tag", "event", "scope"] v
    let f0 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    let f1 ← TsLean.Oracle.reqField fields "_tag" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.reqField fields "event" TsLean.Oracle.decStr
    let f3 ← TsLean.Oracle.reqField fields "scope" (TsLean.Oracle.decEnum ["Any", "Resource"])
    pure ({ fields := f0, _tag := f1, event := f2, scope := f3 } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_Record_tagEventFieldsScopeᵤ002Def5e1012eff0)
end TsLeanCorpus.Apps.PolicyHistoryOptions.Codec

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- generated from apps/policy-history-options.ts — do not edit
def fieldsKey {ε : Type} (fields : (Option (List TsLean.JsString))) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyHistoryOptions.Record_FieldOptions :=
  do
    let cond_2 ← if (fields).isNone then do
        pure ({ fields := none } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_FieldOptions)
      else do
        let fields_some_1 ← fields.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (let x := ({ fields := fields_some_1 } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_RecordFieldsᵤ002Df15a707a244b); ({ fields := (some x.fields) } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_FieldOptions))
    return cond_2
def hasActed {ε : Type} (event : TsLean.JsString) (options : (Option TsLeanCorpus.Apps.PolicyHistoryOptions.Record_HistoryOptions)) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyHistoryOptions.Record_HistoryPolicy :=
  do
    let fieldsKey_3 ← TsLeanCorpus.Apps.PolicyHistoryOptions.fieldsKey (_root_.Option.bind options (fun o => o.fields))
    return ({ fieldsKey_3 with _tag := (TsLean.JsString.ofUtf16 "HasActed"), event := event, scope := (TsLean.Logic.nullish (_root_.Option.bind options (fun o => o.scope)) (fun () => (TsLean.JsString.ofUtf16 "Resource"))) } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_Record_tagEventFieldsScopeᵤ002Def5e1012eff0)
end TsLeanCorpus.Apps.PolicyHistoryOptions

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- extern signatures for apps/policy-history-options.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyHistoryOptions
