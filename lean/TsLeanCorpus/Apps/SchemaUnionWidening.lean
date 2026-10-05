import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- generated from apps/schema-union-widening.ts — do not edit
/-- `Record_tagPath`: the canonical shape `Shape_tag_path_f11b7eb6` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagPath := TsLeanCorpus.Shapes.Shape_tag_path_f11b7eb6
/-- `Record_tag`: the canonical shape `Shape_tag_807ba3e2` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tag := TsLeanCorpus.Shapes.Shape_tag_807ba3e2
end TsLeanCorpus.Apps.SchemaUnionWidening

namespace TsLeanCorpus.Apps.SchemaUnionWidening.Codec
  -- codecs of apps/schema-union-widening.ts's records and unions (T-VAL-05) — do not edit
  /-- `Record_tagPath` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagPath (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagPath) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("path", TsLean.Oracle.encStr x.path)])
  /-- `{rec}` → `Record_tagPath`: declared fields only, required fields present. -/
  def dec_Record_Record_tagPath (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagPath := do
    let fields ← TsLean.Oracle.recFields ["_tag", "path"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "ResourceRef")
    let f1 ← TsLean.Oracle.reqField fields "path" TsLean.Oracle.decStr
    pure ({ _tag := f0, path := f1 } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagPath)
  /-- `Record_tag` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tag (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tag) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)])
  /-- `{rec}` → `Record_tag`: declared fields only, required fields present. -/
  def dec_Record_Record_tag (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tag := do
    let fields ← TsLean.Oracle.recFields ["_tag"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "ActionRef")
    pure ({ _tag := f0 } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tag)
end TsLeanCorpus.Apps.SchemaUnionWidening.Codec

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- generated from apps/schema-union-widening.ts — do not edit
end TsLeanCorpus.Apps.SchemaUnionWidening

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- extern signatures for apps/schema-union-widening.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SchemaUnionWidening
