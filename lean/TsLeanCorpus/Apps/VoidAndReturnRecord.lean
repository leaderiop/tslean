import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.VoidAndReturnRecord
-- generated from apps/void-and-return-record.ts — do not edit
/-- `Sink`: the canonical shape `Shape_record_c8ea4b9f` (structural identity, T-P2-09-F4). -/
abbrev Record_Sink := TsLeanCorpus.Shapes.Shape_record_c8ea4b9f
/-- `RecordFields`: the canonical shape `Shape_fields_1c7206da` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFields := TsLeanCorpus.Shapes.Shape_fields_1c7206da
end TsLeanCorpus.Apps.VoidAndReturnRecord

namespace TsLeanCorpus.Apps.VoidAndReturnRecord.Codec
  -- codecs of apps/void-and-return-record.ts's records and unions (T-VAL-05) — do not edit
  -- no codec for Sink: field record: a function value cannot cross the oracle boundary
  /-- `RecordFields` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordFields (x : TsLeanCorpus.Apps.VoidAndReturnRecord.Record_RecordFields) : TsLean.TslValue :=
    TsLean.TslValue.recV (TsLean.Oracle.optEnc "fields" (TsLean.Oracle.encList TsLean.Oracle.encStr) x.fields)
  /-- `{rec}` → `RecordFields`: declared fields only, required fields present. -/
  def dec_Record_RecordFields (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.VoidAndReturnRecord.Record_RecordFields := do
    let fields ← TsLean.Oracle.recFields ["fields"] v
    let f0 ← TsLean.Oracle.optField fields "fields" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ fields := f0 } : TsLeanCorpus.Apps.VoidAndReturnRecord.Record_RecordFields)
end TsLeanCorpus.Apps.VoidAndReturnRecord.Codec

namespace TsLeanCorpus.Apps.VoidAndReturnRecord
-- generated from apps/void-and-return-record.ts — do not edit
def fieldsKey {ε : Type} (fields : (Option (List TsLean.JsString))) : TsLean.JsResult ε TsLeanCorpus.Apps.VoidAndReturnRecord.Record_RecordFields :=
  do
    let cond_2 ← if (fields).isNone then do
        pure ({ fields := none } : TsLeanCorpus.Apps.VoidAndReturnRecord.Record_RecordFields)
      else do
        let fields_some_1 ← fields.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        pure ({ fields := (some fields_some_1) } : TsLeanCorpus.Apps.VoidAndReturnRecord.Record_RecordFields)
    return cond_2
end TsLeanCorpus.Apps.VoidAndReturnRecord

namespace TsLeanCorpus.Apps.VoidAndReturnRecord
-- extern signatures for apps/void-and-return-record.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.VoidAndReturnRecord
