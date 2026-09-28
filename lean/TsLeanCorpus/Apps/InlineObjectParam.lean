import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.InlineObjectParam
-- generated from apps/inline-object-param.ts — do not edit
structure Record_RecordCountId where
  id : TsLean.JsString
  count : (Option TsLean.JsNum)
  deriving Repr, BEq
structure Record_RecordLabel where
  label : TsLean.JsString
  deriving Repr, BEq
end TsLeanCorpus.Apps.InlineObjectParam

namespace TsLeanCorpus.Apps.InlineObjectParam
-- generated from apps/inline-object-param.ts — do not edit
def makeStamp {ε : Type} (config : Record_RecordCountId) : TsLean.JsResult ε TsLean.JsString :=
  do
    return config.id
def stampLabel {ε : Type} (options : (Option Record_RecordLabel)) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.Logic.nullish (Option.map (fun o => o.label) options) (fun () => (TsLean.JsString.ofUtf16 "unlabeled")))
end TsLeanCorpus.Apps.InlineObjectParam

namespace TsLeanCorpus.Apps.InlineObjectParam
-- extern signatures for apps/inline-object-param.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.InlineObjectParam
