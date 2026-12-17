import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SchemaStructWidening
-- generated from apps/schema-struct-widening.ts — do not edit
/-- `RecordAdvisoryAttributesId-01af014cfaf5`: the canonical shape `Shape_advisory_attributes_id_5a27e42a` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordAdvisoryAttributesIdᵤ002D01af014cfaf5 := TsLeanCorpus.Shapes.Shape_advisory_attributes_id_5a27e42a
/-- `RecordMeaningSignedAtSignerIdSignerRole-118ce9b7c690`: the canonical shape `Shape_meaning_signedAt_signerId_signerRole_7ef31e17` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordMeaningSignedAtSignerIdSignerRoleᵤ002D118ce9b7c690 := TsLeanCorpus.Shapes.Shape_meaning_signedAt_signerId_signerRole_7ef31e17
end TsLeanCorpus.Apps.SchemaStructWidening

namespace TsLeanCorpus.Apps.SchemaStructWidening.Codec
  -- codecs of apps/schema-struct-widening.ts's records and unions (T-VAL-05) — do not edit
  -- no codec for RecordAdvisoryAttributesId-01af014cfaf5: the field `attributes` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
  /-- `RecordMeaningSignedAtSignerIdSignerRole-118ce9b7c690` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordMeaningSignedAtSignerIdSignerRoleᵤ002D118ce9b7c690 (x : TsLeanCorpus.Apps.SchemaStructWidening.Record_RecordMeaningSignedAtSignerIdSignerRoleᵤ002D118ce9b7c690) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("signerId", TsLean.Oracle.encStr x.signerId)] ++ [("meaning", TsLean.Oracle.encStr x.meaning)] ++ TsLean.Oracle.optEnc "signerRole" TsLean.Oracle.encStr x.signerRole ++ [("signedAt", TsLean.Oracle.encNum x.signedAt)])
  /-- `{rec}` → `RecordMeaningSignedAtSignerIdSignerRole-118ce9b7c690`: declared fields only, required fields present. -/
  def dec_Record_RecordMeaningSignedAtSignerIdSignerRoleᵤ002D118ce9b7c690 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaStructWidening.Record_RecordMeaningSignedAtSignerIdSignerRoleᵤ002D118ce9b7c690 := do
    let fields ← TsLean.Oracle.recFields ["signerId", "meaning", "signerRole", "signedAt"] v
    let f0 ← TsLean.Oracle.reqField fields "signerId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "meaning" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.optField fields "signerRole" TsLean.Oracle.decStr
    let f3 ← TsLean.Oracle.reqField fields "signedAt" TsLean.Oracle.decNum
    pure ({ signerId := f0, meaning := f1, signerRole := f2, signedAt := f3 } : TsLeanCorpus.Apps.SchemaStructWidening.Record_RecordMeaningSignedAtSignerIdSignerRoleᵤ002D118ce9b7c690)
end TsLeanCorpus.Apps.SchemaStructWidening.Codec

namespace TsLeanCorpus.Apps.SchemaStructWidening
-- generated from apps/schema-struct-widening.ts — do not edit
def describeObligation {ε : Type} (o : TsLeanCorpus.Apps.SchemaStructWidening.Record_RecordAdvisoryAttributesIdᵤ002D01af014cfaf5) : TsLean.JsResult ε TsLean.JsString :=
  do
    return (if o.advisory then (TsLean.JsString.append (TsLean.JsString.ofUtf16 "advisory: ") o.id) else (TsLean.JsString.append (TsLean.JsString.ofUtf16 "binding: ") o.id))
def describeSignature {ε : Type} (s : TsLeanCorpus.Apps.SchemaStructWidening.Record_RecordMeaningSignedAtSignerIdSignerRoleᵤ002D118ce9b7c690) : TsLean.JsResult ε TsLean.JsString :=
  do
    let str_1 ← TsLean.JsNum.toJsString s.signedAt
    return (TsLean.JsString.append (TsLean.JsString.append (TsLean.JsString.append (TsLean.JsString.append s.signerId (TsLean.JsString.ofUtf16 " attested ")) s.meaning) (TsLean.JsString.ofUtf16 " at ")) (TsLean.JsString.ofUtf16 str_1))
end TsLeanCorpus.Apps.SchemaStructWidening

namespace TsLeanCorpus.Apps.SchemaStructWidening
-- extern signatures for apps/schema-struct-widening.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SchemaStructWidening
