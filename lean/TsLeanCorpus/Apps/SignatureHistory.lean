import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SignatureHistory
-- generated from apps/signature-history.ts — do not edit
/-- `SignatureQuery`: the canonical shape `Shape_resourceId_subjectId_96747652` (structural identity, T-P2-09-F4). -/
abbrev Record_SignatureQuery := TsLeanCorpus.Shapes.Shape_resourceId_subjectId_96747652
/-- `SignatureHistoryShape`: the canonical shape `Shape_name_signaturesFor_a762628d` (structural identity, T-P2-09-F4). -/
abbrev Record_SignatureHistoryShape := TsLeanCorpus.Shapes.Shape_name_signaturesFor_a762628d
/-- `SignatureInput`: the canonical shape `Shape_meaning_resourceId_subjectId_5bf6a62e` (structural identity, T-P2-09-F4). -/
abbrev Record_SignatureInput := TsLeanCorpus.Shapes.Shape_meaning_resourceId_subjectId_5bf6a62e
/-- `ServicesQadi_SignatureHistory-ccbf1342dc46`: the canonical shape `Shape_qadiSignatureHistory_0ca88b55` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesQadi_SignatureHistoryᵤ002Dccbf1342dc46 := TsLeanCorpus.Shapes.Shape_qadiSignatureHistory_0ca88b55
end TsLeanCorpus.Apps.SignatureHistory

namespace TsLeanCorpus.Apps.SignatureHistory.Codec
  -- codecs of apps/signature-history.ts's records and unions (T-VAL-05) — do not edit
  -- no codec for SignatureHistoryShape: field signaturesFor: a function value cannot cross the oracle boundary
  -- no codec for ServicesQadi_SignatureHistory-ccbf1342dc46: field qadi/SignatureHistory: type SignatureHistoryShape has no codec: field signaturesFor: a function value cannot cross the oracle boundary
  /-- `SignatureQuery` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_SignatureQuery (x : TsLeanCorpus.Apps.SignatureHistory.Record_SignatureQuery) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("subjectId", TsLean.Oracle.encStr x.subjectId)] ++ [("resourceId", (TsLean.Oracle.encOption TsLean.Oracle.encStr) x.resourceId)])
  /-- `{rec}` → `SignatureQuery`: declared fields only, required fields present. -/
  def dec_Record_SignatureQuery (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SignatureHistory.Record_SignatureQuery := do
    let fields ← TsLean.Oracle.recFields ["subjectId", "resourceId"] v
    let f0 ← TsLean.Oracle.reqField fields "subjectId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "resourceId" (TsLean.Oracle.decOption TsLean.Oracle.decStr)
    pure ({ subjectId := f0, resourceId := f1 } : TsLeanCorpus.Apps.SignatureHistory.Record_SignatureQuery)
  /-- `SignatureInput` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_SignatureInput (x : TsLeanCorpus.Apps.SignatureHistory.Record_SignatureInput) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("subjectId", TsLean.Oracle.encStr x.subjectId)] ++ TsLean.Oracle.optEnc "resourceId" TsLean.Oracle.encStr x.resourceId ++ [("meaning", TsLean.Oracle.encStr x.meaning)])
  /-- `{rec}` → `SignatureInput`: declared fields only, required fields present. -/
  def dec_Record_SignatureInput (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SignatureHistory.Record_SignatureInput := do
    let fields ← TsLean.Oracle.recFields ["subjectId", "resourceId", "meaning"] v
    let f0 ← TsLean.Oracle.reqField fields "subjectId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.optField fields "resourceId" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.reqField fields "meaning" TsLean.Oracle.decStr
    pure ({ subjectId := f0, resourceId := f1, meaning := f2 } : TsLeanCorpus.Apps.SignatureHistory.Record_SignatureInput)
end TsLeanCorpus.Apps.SignatureHistory.Codec

namespace TsLeanCorpus.Apps.SignatureHistory
-- generated from apps/signature-history.ts — do not edit
end TsLeanCorpus.Apps.SignatureHistory

namespace TsLeanCorpus.Apps.SignatureHistory
-- extern signatures for apps/signature-history.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SignatureHistory
