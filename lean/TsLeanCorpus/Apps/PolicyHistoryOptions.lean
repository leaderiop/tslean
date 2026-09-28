import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Apps.VoidAndReturnRecord

open TsLean

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- generated from apps/policy-history-options.ts — do not edit
/-- `EnumAnyResource`: a union of string literals (Any | Resource). -/
abbrev Enum_EnumAnyResource := TsLean.JsString
structure Record_RecordFieldsScope where
  scope : (Option Enum_EnumAnyResource)
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
structure Record_RecordFields where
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
def hasActed {ε : Type} (event : TsLean.JsString) (options : (Option Record_RecordFieldsScope)) : TsLean.JsResult ε Record_Record_tagEventFieldsScope :=
  do
    let fieldsKey_1 ← TsLeanCorpus.Apps.VoidAndReturnRecord.fieldsKey (Option.bind (fun o => o.fields) options)
    return ({ fieldsKey_1 with _tag := (TsLean.JsString.ofUtf16 "HasActed"), scope := (TsLean.Logic.nullish (Option.bind (fun o => o.scope) options) (fun () => (TsLean.JsString.ofUtf16 "Resource"))) } : Record_Record_tagEventFieldsScope)
end TsLeanCorpus.Apps.PolicyHistoryOptions

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- extern signatures for apps/policy-history-options.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyHistoryOptions
