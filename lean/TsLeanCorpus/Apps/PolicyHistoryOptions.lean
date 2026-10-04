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
/-- `RecordFields`: the canonical shape `Shape_fields_9e3e1efa` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFields := TsLeanCorpus.Shapes.Shape_fields_9e3e1efa
/-- `Record_tagEventFieldsScope`: the canonical shape `Shape_tag_event_fields_scope_3aaca488` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagEventFieldsScope := TsLeanCorpus.Shapes.Shape_tag_event_fields_scope_3aaca488
end TsLeanCorpus.Apps.PolicyHistoryOptions

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- generated from apps/policy-history-options.ts — do not edit
def fieldsKey {ε : Type} (fields : (Option (List TsLean.JsString))) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyHistoryOptions.Record_FieldOptions :=
  do
    let cond_2 ← if (fields).isNone then do
        pure ({ fields := none } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_FieldOptions)
      else do
        let fields_some_1 ← fields.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure (let x := ({ fields := fields_some_1 } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_RecordFields); ({ fields := (some x.fields) } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_FieldOptions))
    return cond_2
def hasActed {ε : Type} (event : TsLean.JsString) (options : (Option TsLeanCorpus.Apps.PolicyHistoryOptions.Record_HistoryOptions)) : TsLean.JsResult ε TsLeanCorpus.Apps.PolicyHistoryOptions.Record_HistoryPolicy :=
  do
    let fieldsKey_3 ← TsLeanCorpus.Apps.PolicyHistoryOptions.fieldsKey (_root_.Option.bind options (fun o => o.fields))
    return ({ fieldsKey_3 with _tag := (TsLean.JsString.ofUtf16 "HasActed"), event := event, scope := (TsLean.Logic.nullish (_root_.Option.bind options (fun o => o.scope)) (fun () => (TsLean.JsString.ofUtf16 "Resource"))) } : TsLeanCorpus.Apps.PolicyHistoryOptions.Record_Record_tagEventFieldsScope)
end TsLeanCorpus.Apps.PolicyHistoryOptions

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- extern signatures for apps/policy-history-options.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyHistoryOptions
