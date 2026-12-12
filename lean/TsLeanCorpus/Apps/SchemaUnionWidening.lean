import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- generated from apps/schema-union-widening.ts — do not edit
/-- `Record_tagPath-06c415df1d35`: the canonical shape `Shape_tag_path_f11b7eb6` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagPathᵤ002D06c415df1d35 := TsLeanCorpus.Shapes.Shape_tag_path_f11b7eb6
/-- `Record_tag-754cb9eb04ae`: the canonical shape `Shape_tag_807ba3e2` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagᵤ002D754cb9eb04ae := TsLeanCorpus.Shapes.Shape_tag_807ba3e2
/-- `Record_tagPath-07d006181059`: the canonical shape `Shape_tag_path_f11b7eb6` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagPathᵤ002D07d006181059 := TsLeanCorpus.Shapes.Shape_tag_path_f11b7eb6
/-- `Record_tag-5434a723f810`: the canonical shape `Shape_tag_807ba3e2` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagᵤ002D5434a723f810 := TsLeanCorpus.Shapes.Shape_tag_807ba3e2
/-- `Record_tagValue-0740d20ec9ef`: the canonical shape `Shape_tag_value_24b2d5d1` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagValueᵤ002D0740d20ec9ef := TsLeanCorpus.Shapes.Shape_tag_value_24b2d5d1
end TsLeanCorpus.Apps.SchemaUnionWidening

namespace TsLeanCorpus.Apps.SchemaUnionWidening.Codec
  -- codecs of apps/schema-union-widening.ts's records and unions (T-VAL-05) — do not edit
  -- no codec for Record_tagValue-0740d20ec9ef: the field `value` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
  /-- `Record_tagPath-06c415df1d35` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagPathᵤ002D06c415df1d35 (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagPathᵤ002D06c415df1d35) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("path", TsLean.Oracle.encStr x.path)])
  /-- `{rec}` → `Record_tagPath-06c415df1d35`: declared fields only, required fields present. -/
  def dec_Record_Record_tagPathᵤ002D06c415df1d35 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagPathᵤ002D06c415df1d35 := do
    let fields ← TsLean.Oracle.recFields ["_tag", "path"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "SubjectRef")
    let f1 ← TsLean.Oracle.reqField fields "path" TsLean.Oracle.decStr
    pure ({ _tag := f0, path := f1 } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagPathᵤ002D06c415df1d35)
  /-- `Record_tag-754cb9eb04ae` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagᵤ002D754cb9eb04ae (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagᵤ002D754cb9eb04ae) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)])
  /-- `{rec}` → `Record_tag-754cb9eb04ae`: declared fields only, required fields present. -/
  def dec_Record_Record_tagᵤ002D754cb9eb04ae (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagᵤ002D754cb9eb04ae := do
    let fields ← TsLean.Oracle.recFields ["_tag"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "SubjectIdRef")
    pure ({ _tag := f0 } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagᵤ002D754cb9eb04ae)
  /-- `Record_tagPath-07d006181059` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagPathᵤ002D07d006181059 (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagPathᵤ002D07d006181059) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("path", TsLean.Oracle.encStr x.path)])
  /-- `{rec}` → `Record_tagPath-07d006181059`: declared fields only, required fields present. -/
  def dec_Record_Record_tagPathᵤ002D07d006181059 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagPathᵤ002D07d006181059 := do
    let fields ← TsLean.Oracle.recFields ["_tag", "path"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "ResourceRef")
    let f1 ← TsLean.Oracle.reqField fields "path" TsLean.Oracle.decStr
    pure ({ _tag := f0, path := f1 } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagPathᵤ002D07d006181059)
  /-- `Record_tag-5434a723f810` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Record_tagᵤ002D5434a723f810 (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagᵤ002D5434a723f810) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)])
  /-- `{rec}` → `Record_tag-5434a723f810`: declared fields only, required fields present. -/
  def dec_Record_Record_tagᵤ002D5434a723f810 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagᵤ002D5434a723f810 := do
    let fields ← TsLean.Oracle.recFields ["_tag"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decLitStr "ActionRef")
    pure ({ _tag := f0 } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_Record_tagᵤ002D5434a723f810)
end TsLeanCorpus.Apps.SchemaUnionWidening.Codec

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- generated from apps/schema-union-widening.ts — do not edit
end TsLeanCorpus.Apps.SchemaUnionWidening

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- extern signatures for apps/schema-union-widening.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SchemaUnionWidening
