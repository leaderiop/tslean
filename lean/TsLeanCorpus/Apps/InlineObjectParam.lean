import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.InlineObjectParam
-- generated from apps/inline-object-param.ts — do not edit
end TsLeanCorpus.Apps.InlineObjectParam

namespace TsLeanCorpus.Apps.InlineObjectParam
-- generated from apps/inline-object-param.ts — do not edit
def makeStamp (config : TsLean.Value) : JsResult Empty TsLean.JsString :=
  do
    return config.id
def stampLabel (options : TsLean.Value) : JsResult Empty TsLean.JsString :=
  do
    let opt_1 ← TsLean.Option.chain options
    return «TsLean.Logic.nullish» opt_1 (fun  => «TsLean.JsString.ofUtf16» "unlabeled")
end TsLeanCorpus.Apps.InlineObjectParam

namespace TsLeanCorpus.Apps.InlineObjectParam
-- extern signatures for apps/inline-object-param.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.InlineObjectParam
