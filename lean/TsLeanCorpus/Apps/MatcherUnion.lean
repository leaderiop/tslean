import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.MatcherUnion
-- generated from apps/matcher-union.ts — do not edit
/-- `Record_tag`: the canonical shape `Shape_tag_807ba3e2` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tag := TsLeanCorpus.Shapes.Shape_tag_807ba3e2
/-- `Record_tagValue`: the canonical shape `Shape_tag_value_47794f9a` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagValue := TsLeanCorpus.Shapes.Shape_tag_value_47794f9a
end TsLeanCorpus.Apps.MatcherUnion

namespace TsLeanCorpus.Apps.MatcherUnion.Codec
  -- codecs of apps/matcher-union.ts's records and unions (T-VAL-05) — do not edit
  /-- `Record_tag` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tag (x : TsLeanCorpus.Apps.MatcherUnion.Record_Record_tag) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)])
  /-- `{rec}` → `Record_tag`: declared fields only, required fields present. -/
  def dec_Record_Record_tag (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_Record_tag := do
    let fields ← TsLean.Oracle.recFields ["_tag"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "Exists")
    pure ({ _tag := f0 } : TsLeanCorpus.Apps.MatcherUnion.Record_Record_tag)
  /-- `Record_tagValue` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagValue (x : TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagValue) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("value", TsLean.Oracle.encNum x.value)])
  /-- `{rec}` → `Record_tagValue`: declared fields only, required fields present. -/
  def dec_Record_Record_tagValue (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagValue := do
    let fields ← TsLean.Oracle.recFields ["_tag", "value"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "Lt")
    let f1 ← TsLean.Oracle.reqField fields "value" TsLean.Oracle.decNum
    pure ({ _tag := f0, value := f1 } : TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagValue)
end TsLeanCorpus.Apps.MatcherUnion.Codec

namespace TsLeanCorpus.Apps.MatcherUnion
-- generated from apps/matcher-union.ts — do not edit
end TsLeanCorpus.Apps.MatcherUnion

namespace TsLeanCorpus.Apps.MatcherUnion
-- extern signatures for apps/matcher-union.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.MatcherUnion
