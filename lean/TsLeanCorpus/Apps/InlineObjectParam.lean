import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.InlineObjectParam
-- generated from apps/inline-object-param.ts — do not edit
/-- `RecordCountId`: the canonical shape `Shape_count_id_c70aace1` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordCountId := TsLeanCorpus.Shapes.Shape_count_id_c70aace1
/-- `RecordLabel`: the canonical shape `Shape_label_4db6d42f` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordLabel := TsLeanCorpus.Shapes.Shape_label_4db6d42f
end TsLeanCorpus.Apps.InlineObjectParam

namespace TsLeanCorpus.Apps.InlineObjectParam
-- generated from apps/inline-object-param.ts — do not edit
def makeStamp {ε : Type} (config : TsLeanCorpus.Apps.InlineObjectParam.Record_RecordCountId) : TsLean.JsResult ε TsLean.JsString :=
  do
    return config.id
def stampLabel {ε : Type} (options : (Option TsLeanCorpus.Apps.InlineObjectParam.Record_RecordLabel)) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.Logic.nullish (_root_.Option.map (fun o => o.label) options) (fun () => (TsLean.JsString.ofUtf16 "unlabeled")))
end TsLeanCorpus.Apps.InlineObjectParam

namespace TsLeanCorpus.Apps.InlineObjectParam
-- extern signatures for apps/inline-object-param.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.InlineObjectParam
