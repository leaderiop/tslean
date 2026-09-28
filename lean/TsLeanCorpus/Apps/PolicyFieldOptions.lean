import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Apps.VoidAndReturnRecord

open TsLean

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- generated from apps/policy-field-options.ts — do not edit
structure Record_RecordFields where
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
structure Record_Record_tagFieldsRole where
  _tag : TsLean.JsString
  role : TsLean.JsString
  fields : (Option (List TsLean.JsString))
  deriving Repr, BEq
end TsLeanCorpus.Apps.PolicyFieldOptions

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- generated from apps/policy-field-options.ts — do not edit
def hasRole {ε : Type} (role : TsLean.JsString) (options : (Option Record_RecordFields)) : TsLean.JsResult ε Record_Record_tagFieldsRole :=
  do
    let fieldsKey_1 ← TsLeanCorpus.Apps.VoidAndReturnRecord.fieldsKey (Option.bind (fun o => o.fields) options)
    return ({ fieldsKey_1 with _tag := (TsLean.JsString.ofUtf16 "HasRole") } : Record_Record_tagFieldsRole)
end TsLeanCorpus.Apps.PolicyFieldOptions

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- extern signatures for apps/policy-field-options.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyFieldOptions
