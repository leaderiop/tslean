import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- generated from apps/schema-union-widening.ts — do not edit
/-- `RecordSubjectIdRef-2d9b305be449`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordSubjectIdRefᵤ002D2d9b305be449 := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `RecordActionRef-2d9b305be449`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordActionRefᵤ002D2d9b305be449 := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `RecordSubjectRef-376040968c75`: the canonical shape `Shape_path_447c30cb` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordSubjectRefᵤ002D376040968c75 := TsLeanCorpus.Shapes.Shape_path_447c30cb
/-- `RecordResourceRef-376040968c75`: the canonical shape `Shape_path_447c30cb` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordResourceRefᵤ002D376040968c75 := TsLeanCorpus.Shapes.Shape_path_447c30cb
/-- `RecordLiteralRef-af1ad33ac32d`: the canonical shape `Shape_value_b0489c83` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordLiteralRefᵤ002Daf1ad33ac32d := TsLeanCorpus.Shapes.Shape_value_b0489c83
/-- `UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRef-452eca6cd728`: tagged union (tag `_tag`), one constructor per variant (T-P0-29). -/
inductive Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 where
  | SubjectIdRef (v : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectIdRefᵤ002D2d9b305be449)
  | ActionRef (v : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordActionRefᵤ002D2d9b305be449)
  | SubjectRef (v : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectRefᵤ002D376040968c75)
  | ResourceRef (v : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordResourceRefᵤ002D376040968c75)
  | LiteralRef (v : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordLiteralRefᵤ002Daf1ad33ac32d)
def Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsTag : TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 → TsLean.JsString
  | .SubjectIdRef _ => (TsLean.JsString.ofUtf16 "SubjectIdRef")
  | .ActionRef _ => (TsLean.JsString.ofUtf16 "ActionRef")
  | .SubjectRef _ => (TsLean.JsString.ofUtf16 "SubjectRef")
  | .ResourceRef _ => (TsLean.JsString.ofUtf16 "ResourceRef")
  | .LiteralRef _ => (TsLean.JsString.ofUtf16 "LiteralRef")
def Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsAs_SubjectIdRef : TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 → Option TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectIdRefᵤ002D2d9b305be449
  | .SubjectIdRef v => some v
  | _ => none
def Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsAs_ActionRef : TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 → Option TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordActionRefᵤ002D2d9b305be449
  | .ActionRef v => some v
  | _ => none
def Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsAs_SubjectRef : TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 → Option TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectRefᵤ002D376040968c75
  | .SubjectRef v => some v
  | _ => none
def Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsAs_ResourceRef : TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 → Option TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordResourceRefᵤ002D376040968c75
  | .ResourceRef v => some v
  | _ => none
def Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsAs_LiteralRef : TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 → Option TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordLiteralRefᵤ002Daf1ad33ac32d
  | .LiteralRef v => some v
  | _ => none
/-- `EnumActionRefLiteralRefResourceRefSubjectIdRefSubjectRef`: a union of string literals (ActionRef | LiteralRef | ResourceRef | SubjectIdRef | SubjectRef). -/
abbrev Enum_EnumActionRefLiteralRefResourceRefSubjectIdRefSubjectRef := TsLean.JsString
/-- `EnumActionRefLiteralRefResourceRefSubjectIdRef`: a union of string literals (ActionRef | LiteralRef | ResourceRef | SubjectIdRef). -/
abbrev Enum_EnumActionRefLiteralRefResourceRefSubjectIdRef := TsLean.JsString
/-- `EnumActionRefLiteralRefResourceRef`: a union of string literals (ActionRef | LiteralRef | ResourceRef). -/
abbrev Enum_EnumActionRefLiteralRefResourceRef := TsLean.JsString
/-- `EnumActionRefLiteralRef`: a union of string literals (ActionRef | LiteralRef). -/
abbrev Enum_EnumActionRefLiteralRef := TsLean.JsString
end TsLeanCorpus.Apps.SchemaUnionWidening

namespace TsLeanCorpus.Apps.SchemaUnionWidening.Codec
  -- codecs of apps/schema-union-widening.ts's records and unions (T-VAL-05) — do not edit
  -- no codec for RecordLiteralRef-af1ad33ac32d: the field `value` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
  -- no codec for UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRef-452eca6cd728: variant LiteralRef of UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRef-452eca6cd728 has no codec: the field `value` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
  /-- `RecordSubjectIdRef-2d9b305be449` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordSubjectIdRefᵤ002D2d9b305be449 (_x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectIdRefᵤ002D2d9b305be449) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `RecordSubjectIdRef-2d9b305be449`: declared fields only, required fields present. -/
  def dec_Record_RecordSubjectIdRefᵤ002D2d9b305be449 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectIdRefᵤ002D2d9b305be449 := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectIdRefᵤ002D2d9b305be449)
  /-- `RecordActionRef-2d9b305be449` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordActionRefᵤ002D2d9b305be449 (_x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordActionRefᵤ002D2d9b305be449) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `RecordActionRef-2d9b305be449`: declared fields only, required fields present. -/
  def dec_Record_RecordActionRefᵤ002D2d9b305be449 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordActionRefᵤ002D2d9b305be449 := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordActionRefᵤ002D2d9b305be449)
  /-- `RecordSubjectRef-376040968c75` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordSubjectRefᵤ002D376040968c75 (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectRefᵤ002D376040968c75) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("path", TsLean.Oracle.encStr x.path)])
  /-- `{rec}` → `RecordSubjectRef-376040968c75`: declared fields only, required fields present. -/
  def dec_Record_RecordSubjectRefᵤ002D376040968c75 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectRefᵤ002D376040968c75 := do
    let fields ← TsLean.Oracle.recFields ["path"] v
    let f0 ← TsLean.Oracle.reqField fields "path" TsLean.Oracle.decStr
    pure ({ path := f0 } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectRefᵤ002D376040968c75)
  /-- `RecordResourceRef-376040968c75` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordResourceRefᵤ002D376040968c75 (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordResourceRefᵤ002D376040968c75) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("path", TsLean.Oracle.encStr x.path)])
  /-- `{rec}` → `RecordResourceRef-376040968c75`: declared fields only, required fields present. -/
  def dec_Record_RecordResourceRefᵤ002D376040968c75 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordResourceRefᵤ002D376040968c75 := do
    let fields ← TsLean.Oracle.recFields ["path"] v
    let f0 ← TsLean.Oracle.reqField fields "path" TsLean.Oracle.decStr
    pure ({ path := f0 } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordResourceRefᵤ002D376040968c75)
end TsLeanCorpus.Apps.SchemaUnionWidening.Codec

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- generated from apps/schema-union-widening.ts — do not edit
def action {ε : Type} : TsLean.JsResult ε TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 :=
  do
    return (TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.ActionRef ({ } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordActionRefᵤ002D2d9b305be449))
def isPathRef {ε : Type} (ref : TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728) : TsLean.JsResult ε Bool :=
  do
    return (((TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsTag ref) == (TsLean.JsString.ofUtf16 "SubjectRef")) || ((TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsTag ref) == (TsLean.JsString.ofUtf16 "ResourceRef")))
def literal {ε : Type} (value : TsLean.Unknown) : TsLean.JsResult ε TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 :=
  do
    return (TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.LiteralRef ({ value := value } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordLiteralRefᵤ002Daf1ad33ac32d))
def refText {ε : Type} (ref : TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728) : TsLean.JsResult ε TsLean.JsString :=
  do
    if ((TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsTag ref) == (TsLean.JsString.ofUtf16 "SubjectRef")) then
      let ref_SubjectRef_1 ← (TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsAs_SubjectRef ref).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (TsLean.JsString.append (TsLean.JsString.ofUtf16 "subject.") ref_SubjectRef_1.path)
    else
      if ((TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsTag ref) == (TsLean.JsString.ofUtf16 "SubjectIdRef")) then
        return (TsLean.JsString.ofUtf16 "subject.id")
      else
        if ((TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsTag ref) == (TsLean.JsString.ofUtf16 "ResourceRef")) then
          let ref_ResourceRef_2 ← (TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsAs_ResourceRef ref).getDM (TsLean.failModel TsLean.ModelError.unsupported)
          return (TsLean.JsString.append (TsLean.JsString.ofUtf16 "resource.") ref_ResourceRef_2.path)
        else
          if ((TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.tsTag ref) == (TsLean.JsString.ofUtf16 "ActionRef")) then
            return (TsLean.JsString.ofUtf16 "action")
          else
            return (TsLean.JsString.ofUtf16 "literal")
def resource {ε : Type} (path : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 :=
  do
    return (TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.ResourceRef ({ path := path } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordResourceRefᵤ002D376040968c75))
def subject {ε : Type} (path : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 :=
  do
    return (TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.SubjectRef ({ path := path } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectRefᵤ002D376040968c75))
def subjectId {ε : Type} : TsLean.JsResult ε TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728 :=
  do
    return (TsLeanCorpus.Apps.SchemaUnionWidening.Union_UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRefᵤ002D452eca6cd728.SubjectIdRef ({ } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_RecordSubjectIdRefᵤ002D2d9b305be449))
end TsLeanCorpus.Apps.SchemaUnionWidening

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- extern signatures for apps/schema-union-widening.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SchemaUnionWidening
