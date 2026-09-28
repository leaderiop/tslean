import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- generated from apps/policy-field-options.ts — do not edit
end TsLeanCorpus.Apps.PolicyFieldOptions

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- generated from apps/policy-field-options.ts — do not edit
def hasRole (role : TsLean.Value options : TsLean.Value) : JsResult Empty Record_tagFieldsRole :=
  do
    let opt_1 ← TsLean.Option.chain options
    let fieldsKey_2 ← fieldsKey opt_1
    return «TsLean.Record.update» fieldsKey_2 { _tag := «TsLean.JsString.ofUtf16» "HasRole" }
end TsLeanCorpus.Apps.PolicyFieldOptions

namespace TsLeanCorpus.Apps.PolicyFieldOptions
-- extern signatures for apps/policy-field-options.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyFieldOptions
