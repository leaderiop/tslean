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

namespace TsLeanCorpus.Apps.InlineObjectParam.Codec
  -- codecs of apps/inline-object-param.ts's records and unions (T-VAL-05) — do not edit
  /-- `RecordCountId` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordCountId (x : TsLeanCorpus.Apps.InlineObjectParam.Record_RecordCountId) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("id", TsLean.Oracle.encStr x.id)] ++ TsLean.Oracle.optEnc "count" TsLean.Oracle.encNum x.count)
  /-- `{rec}` → `RecordCountId`: declared fields only, required fields present. -/
  def dec_Record_RecordCountId (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.InlineObjectParam.Record_RecordCountId := do
    let fields ← TsLean.Oracle.recFields ["id", "count"] v
    let f0 ← TsLean.Oracle.reqField fields "id" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.optField fields "count" TsLean.Oracle.decNum
    pure ({ id := f0, count := f1 } : TsLeanCorpus.Apps.InlineObjectParam.Record_RecordCountId)
  /-- `RecordLabel` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordLabel (x : TsLeanCorpus.Apps.InlineObjectParam.Record_RecordLabel) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("label", TsLean.Oracle.encStr x.label)])
  /-- `{rec}` → `RecordLabel`: declared fields only, required fields present. -/
  def dec_Record_RecordLabel (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.InlineObjectParam.Record_RecordLabel := do
    let fields ← TsLean.Oracle.recFields ["label"] v
    let f0 ← TsLean.Oracle.reqField fields "label" TsLean.Oracle.decStr
    pure ({ label := f0 } : TsLeanCorpus.Apps.InlineObjectParam.Record_RecordLabel)
end TsLeanCorpus.Apps.InlineObjectParam.Codec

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
