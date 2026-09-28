import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- generated from apps/policy-history-options.ts — do not edit
structure Record_RecordFields where
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
/-- `EnumAnyResource`: a union of string literals (Any | Resource). -/
abbrev Enum_EnumAnyResource := TsLean.JsString
structure Record_RecordFieldsScope where
  scope : (Option Enum_EnumAnyResource)
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
structure Record_Record_tagEventFieldsScope where
  _tag : TsLean.JsString
  event : TsLean.JsString
  scope : TsLean.JsString
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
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
