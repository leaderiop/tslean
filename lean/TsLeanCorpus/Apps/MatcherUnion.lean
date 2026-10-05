import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.MatcherUnion
-- generated from apps/matcher-union.ts — do not edit
/-- `Record_tag-9795504c5970`: the canonical shape `Shape_tag_807ba3e2` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagᵤ002D9795504c5970 := TsLeanCorpus.Shapes.Shape_tag_807ba3e2
/-- `Record_tagValue-8ddf97767c64`: the canonical shape `Shape_tag_value_47794f9a` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagValueᵤ002D8ddf97767c64 := TsLeanCorpus.Shapes.Shape_tag_value_47794f9a
/-- `Record_tagValue-a0b096392a82`: the canonical shape `Shape_tag_value_47794f9a` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagValueᵤ002Da0b096392a82 := TsLeanCorpus.Shapes.Shape_tag_value_47794f9a
end TsLeanCorpus.Apps.MatcherUnion

namespace TsLeanCorpus.Apps.MatcherUnion.Codec
  -- codecs of apps/matcher-union.ts's records and unions (T-VAL-05) — do not edit
  /-- `Record_tag-9795504c5970` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagᵤ002D9795504c5970 (x : TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagᵤ002D9795504c5970) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)])
  /-- `{rec}` → `Record_tag-9795504c5970`: declared fields only, required fields present. -/
  def dec_Record_Record_tagᵤ002D9795504c5970 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagᵤ002D9795504c5970 := do
    let fields ← TsLean.Oracle.recFields ["_tag"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "Exists")
    pure ({ _tag := f0 } : TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagᵤ002D9795504c5970)
  /-- `Record_tagValue-8ddf97767c64` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagValueᵤ002D8ddf97767c64 (x : TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagValueᵤ002D8ddf97767c64) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("value", TsLean.Oracle.encNum x.value)])
  /-- `{rec}` → `Record_tagValue-8ddf97767c64`: declared fields only, required fields present. -/
  def dec_Record_Record_tagValueᵤ002D8ddf97767c64 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagValueᵤ002D8ddf97767c64 := do
    let fields ← TsLean.Oracle.recFields ["_tag", "value"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "Gte")
    let f1 ← TsLean.Oracle.reqField fields "value" TsLean.Oracle.decNum
    pure ({ _tag := f0, value := f1 } : TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagValueᵤ002D8ddf97767c64)
  /-- `Record_tagValue-a0b096392a82` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagValueᵤ002Da0b096392a82 (x : TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagValueᵤ002Da0b096392a82) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("value", TsLean.Oracle.encNum x.value)])
  /-- `{rec}` → `Record_tagValue-a0b096392a82`: declared fields only, required fields present. -/
  def dec_Record_Record_tagValueᵤ002Da0b096392a82 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagValueᵤ002Da0b096392a82 := do
    let fields ← TsLean.Oracle.recFields ["_tag", "value"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "Lt")
    let f1 ← TsLean.Oracle.reqField fields "value" TsLean.Oracle.decNum
    pure ({ _tag := f0, value := f1 } : TsLeanCorpus.Apps.MatcherUnion.Record_Record_tagValueᵤ002Da0b096392a82)
end TsLeanCorpus.Apps.MatcherUnion.Codec

namespace TsLeanCorpus.Apps.MatcherUnion
-- generated from apps/matcher-union.ts — do not edit
end TsLeanCorpus.Apps.MatcherUnion

namespace TsLeanCorpus.Apps.MatcherUnion
-- extern signatures for apps/matcher-union.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.MatcherUnion
