import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.InlineObjectParam
-- generated from apps/inline-object-param.ts — do not edit
/-- `RecordCountId-0627b86fe527`: the canonical shape `Shape_count_id_c70aace1` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordCountIdᵤ002D0627b86fe527 := TsLeanCorpus.Shapes.Shape_count_id_c70aace1
/-- `RecordLabel-c9d2fa5039c9`: the canonical shape `Shape_label_4db6d42f` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordLabelᵤ002Dc9d2fa5039c9 := TsLeanCorpus.Shapes.Shape_label_4db6d42f
end TsLeanCorpus.Apps.InlineObjectParam

namespace TsLeanCorpus.Apps.InlineObjectParam.Codec
  -- codecs of apps/inline-object-param.ts's records and unions (T-VAL-05) — do not edit
  /-- `RecordCountId-0627b86fe527` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordCountIdᵤ002D0627b86fe527 (x : TsLeanCorpus.Apps.InlineObjectParam.Record_RecordCountIdᵤ002D0627b86fe527) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("id", TsLean.Oracle.encStr x.id)] ++ TsLean.Oracle.optEnc "count" TsLean.Oracle.encNum x.count)
  /-- `{rec}` → `RecordCountId-0627b86fe527`: declared fields only, required fields present. -/
  def dec_Record_RecordCountIdᵤ002D0627b86fe527 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.InlineObjectParam.Record_RecordCountIdᵤ002D0627b86fe527 := do
    let fields ← TsLean.Oracle.recFields ["id", "count"] v
    let f0 ← TsLean.Oracle.reqField fields "id" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.optField fields "count" TsLean.Oracle.decNum
    pure ({ id := f0, count := f1 } : TsLeanCorpus.Apps.InlineObjectParam.Record_RecordCountIdᵤ002D0627b86fe527)
  /-- `RecordLabel-c9d2fa5039c9` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordLabelᵤ002Dc9d2fa5039c9 (x : TsLeanCorpus.Apps.InlineObjectParam.Record_RecordLabelᵤ002Dc9d2fa5039c9) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("label", TsLean.Oracle.encStr x.label)])
  /-- `{rec}` → `RecordLabel-c9d2fa5039c9`: declared fields only, required fields present. -/
  def dec_Record_RecordLabelᵤ002Dc9d2fa5039c9 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.InlineObjectParam.Record_RecordLabelᵤ002Dc9d2fa5039c9 := do
    let fields ← TsLean.Oracle.recFields ["label"] v
    let f0 ← TsLean.Oracle.reqField fields "label" TsLean.Oracle.decStr
    pure ({ label := f0 } : TsLeanCorpus.Apps.InlineObjectParam.Record_RecordLabelᵤ002Dc9d2fa5039c9)
end TsLeanCorpus.Apps.InlineObjectParam.Codec

namespace TsLeanCorpus.Apps.InlineObjectParam
-- generated from apps/inline-object-param.ts — do not edit
def makeStamp {ε : Type} (config : TsLeanCorpus.Apps.InlineObjectParam.Record_RecordCountIdᵤ002D0627b86fe527) : TsLean.JsResult ε TsLean.JsString :=
  do
    return config.id
def stampLabel {ε : Type} (options : (Option TsLeanCorpus.Apps.InlineObjectParam.Record_RecordLabelᵤ002Dc9d2fa5039c9)) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (TsLean.Logic.nullish (_root_.Option.map (fun o => o.label) options) (fun () => (TsLean.JsString.ofUtf16 "unlabeled")))
end TsLeanCorpus.Apps.InlineObjectParam

namespace TsLeanCorpus.Apps.InlineObjectParam
-- extern signatures for apps/inline-object-param.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.InlineObjectParam
