import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SchemaStructWidening
-- generated from apps/schema-struct-widening.ts — do not edit
/-- `RecordAdvisoryAttributesId-fd7d62be5bda`: the canonical shape `Shape_advisory_attributes_id_5a27e42a` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordAdvisoryAttributesIdᵤ002Dfd7d62be5bda := TsLeanCorpus.Shapes.Shape_advisory_attributes_id_5a27e42a
end TsLeanCorpus.Apps.SchemaStructWidening

namespace TsLeanCorpus.Apps.SchemaStructWidening.Codec
  -- codecs of apps/schema-struct-widening.ts's records and unions (T-VAL-05) — do not edit
  -- no codec for RecordAdvisoryAttributesId-fd7d62be5bda: the field `attributes` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
end TsLeanCorpus.Apps.SchemaStructWidening.Codec

namespace TsLeanCorpus.Apps.SchemaStructWidening
-- generated from apps/schema-struct-widening.ts — do not edit
def describeObligation {ε : Type} (o : TsLeanCorpus.Apps.SchemaStructWidening.Record_RecordAdvisoryAttributesIdᵤ002Dfd7d62be5bda) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (if o.advisory then (TsLean.JsString.append (TsLean.JsString.ofUtf16 "advisory: ") o.id) else (TsLean.JsString.append (TsLean.JsString.ofUtf16 "binding: ") o.id))
end TsLeanCorpus.Apps.SchemaStructWidening

namespace TsLeanCorpus.Apps.SchemaStructWidening
-- extern signatures for apps/schema-struct-widening.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SchemaStructWidening
