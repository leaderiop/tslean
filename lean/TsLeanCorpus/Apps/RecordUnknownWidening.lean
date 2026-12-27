import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.RecordUnknownWidening
-- generated from apps/record-unknown-widening.ts — do not edit
/-- `Stamped`: the canonical shape `Shape_attributes_id_60d6f2bd` (structural identity, T-P2-09-F4). -/
abbrev Record_Stamped := TsLeanCorpus.Shapes.Shape_attributes_id_60d6f2bd
end TsLeanCorpus.Apps.RecordUnknownWidening

namespace TsLeanCorpus.Apps.RecordUnknownWidening.Codec
  -- codecs of apps/record-unknown-widening.ts's records and unions (T-VAL-05) — do not edit
  /-- `Stamped` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Stamped (x : TsLeanCorpus.Apps.RecordUnknownWidening.Record_Stamped) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("id", TsLean.Oracle.encStr x.id)] ++ [("attributes", (TsLean.Oracle.encMap TsLean.Oracle.encUnknown) x.attributes)])
  /-- `{rec}` → `Stamped`: declared fields only, required fields present. -/
  def dec_Record_Stamped (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.RecordUnknownWidening.Record_Stamped := do
    let fields ← TsLean.Oracle.recFields ["id", "attributes"] v
    let f0 ← TsLean.Oracle.reqField fields "id" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "attributes" (TsLean.Oracle.decMap TsLean.Oracle.KeyKind.str TsLean.Oracle.decUnknown)
    pure ({ id := f0, attributes := f1 } : TsLeanCorpus.Apps.RecordUnknownWidening.Record_Stamped)
end TsLeanCorpus.Apps.RecordUnknownWidening.Codec

namespace TsLeanCorpus.Apps.RecordUnknownWidening
-- generated from apps/record-unknown-widening.ts — do not edit
def resourceIdentity {ε : Type} (self : (TsLean.JsMap TsLean.Unknown)) : TsLean.JsResult ε (TsLean.JsMap TsLean.Unknown) :=
  do
    return self
def stamp {ε : Type} (id : TsLean.JsString) (attributes : (TsLean.JsMap TsLean.Unknown)) : TsLean.JsResult ε TsLeanCorpus.Apps.RecordUnknownWidening.Record_Stamped :=
  do
    return ({ id := id, attributes := attributes } : TsLeanCorpus.Apps.RecordUnknownWidening.Record_Stamped)
end TsLeanCorpus.Apps.RecordUnknownWidening

namespace TsLeanCorpus.Apps.RecordUnknownWidening
-- extern signatures for apps/record-unknown-widening.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.RecordUnknownWidening
