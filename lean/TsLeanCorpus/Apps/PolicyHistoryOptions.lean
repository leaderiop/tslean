import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- generated from apps/policy-history-options.ts — do not edit
/-- `RecordFields`: the canonical shape `Shape_fields_1c7206da` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFields := TsLeanCorpus.Shapes.Shape_fields_1c7206da
/-- `EnumAnyResource`: a union of string literals (Any | Resource). -/
abbrev Enum_EnumAnyResource := TsLean.JsString
/-- `RecordFieldsScope`: the canonical shape `Shape_fields_scope_8cd0515e` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFieldsScope := TsLeanCorpus.Shapes.Shape_fields_scope_8cd0515e
/-- `Record_tagEventFieldsScope`: the canonical shape `Shape_tag_event_fields_scope_3aaca488` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagEventFieldsScope := TsLeanCorpus.Shapes.Shape_tag_event_fields_scope_3aaca488
/-- `FieldOptions`: the canonical shape `Shape_fields_1c7206da` (structural identity, T-P2-09-F4). -/
abbrev Record_FieldOptions := TsLeanCorpus.Shapes.Shape_fields_1c7206da
/-- `HistoryOptions`: the canonical shape `Shape_fields_scope_8cd0515e` (structural identity, T-P2-09-F4). -/
abbrev Record_HistoryOptions := TsLeanCorpus.Shapes.Shape_fields_scope_8cd0515e
/-- `HistoryPolicy`: the canonical shape `Shape_tag_event_fields_scope_3aaca488` (structural identity, T-P2-09-F4). -/
abbrev Record_HistoryPolicy := TsLeanCorpus.Shapes.Shape_tag_event_fields_scope_3aaca488
end TsLeanCorpus.Apps.PolicyHistoryOptions

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- generated from apps/policy-history-options.ts — do not edit
def fieldsKey {ε : Type} (fields : (Option (List TsLean.JsString))) : TsLean.JsResult ε Record_RecordFields :=
  do
    let cond_2 ← if (fields).isNone then do
        pure ({ fields := none } : Record_RecordFields)
      else do
        let fields_some_1 ← fields.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure ({ fields := (some fields_some_1) } : Record_RecordFields)
    return cond_2
def hasActed {ε : Type} (event : TsLean.JsString) (options : (Option Record_RecordFieldsScope)) : TsLean.JsResult ε Record_Record_tagEventFieldsScope :=
  do
    let fieldsKey_3 ← fieldsKey (Option.bind options (fun o => o.fields))
    return ({ fieldsKey_3 with _tag := (TsLean.JsString.ofUtf16 "HasActed"), event := event, scope := (TsLean.Logic.nullish (Option.bind options (fun o => o.scope)) (fun () => (TsLean.JsString.ofUtf16 "Resource"))) } : Record_Record_tagEventFieldsScope)
end TsLeanCorpus.Apps.PolicyHistoryOptions

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- extern signatures for apps/policy-history-options.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyHistoryOptions
