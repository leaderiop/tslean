import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- generated from apps/policy-history-options.ts — do not edit
end TsLeanCorpus.Apps.PolicyHistoryOptions

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- generated from apps/policy-history-options.ts — do not edit
def hasActed (event : TsLean.Value options : TsLean.Value) : JsResult Empty Record_tagEventFieldsScope :=
  do
    let opt_1 ← TsLean.Option.chain options
    let fieldsKey_2 ← fieldsKey opt_1
    let opt_3 ← TsLean.Option.chain options
    return «TsLean.Record.update» fieldsKey_2 { _tag := «TsLean.JsString.ofUtf16» "HasActed", scope := «TsLean.Logic.nullish» opt_3 (fun  => «TsLean.JsString.ofUtf16» "Resource") }
end TsLeanCorpus.Apps.PolicyHistoryOptions

namespace TsLeanCorpus.Apps.PolicyHistoryOptions
-- extern signatures for apps/policy-history-options.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyHistoryOptions
