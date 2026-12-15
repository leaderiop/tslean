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
  -- no codec for Stamped: the field `attributes` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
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
