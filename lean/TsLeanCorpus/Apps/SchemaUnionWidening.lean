import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- generated from apps/schema-union-widening.ts — do not edit
/-- `ValueRefActionRef`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_ValueRefActionRef := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `ValueRefLiteralRef`: the canonical shape `Shape_value_b0489c83` (structural identity, T-P2-09-F4). -/
abbrev Record_ValueRefLiteralRef := TsLeanCorpus.Shapes.Shape_value_b0489c83
/-- `ValueRefResourceRef`: the canonical shape `Shape_path_447c30cb` (structural identity, T-P2-09-F4). -/
abbrev Record_ValueRefResourceRef := TsLeanCorpus.Shapes.Shape_path_447c30cb
/-- `ValueRefSubjectIdRef`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_ValueRefSubjectIdRef := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `ValueRefSubjectRef`: the canonical shape `Shape_path_447c30cb` (structural identity, T-P2-09-F4). -/
abbrev Record_ValueRefSubjectRef := TsLeanCorpus.Shapes.Shape_path_447c30cb
/-- `ValueRef`: the canonical shape `Union_ActionRef_LiteralRef_ResourceRef_Subject_2004ba93` (structural identity, T-P6-295). -/
abbrev Union_ValueRef := TsLeanCorpus.Shapes.Union_ActionRef_LiteralRef_ResourceRef_Subject_2004ba93
namespace Union_ValueRef
export TsLeanCorpus.Shapes.Union_ActionRef_LiteralRef_ResourceRef_Subject_2004ba93 (ActionRef LiteralRef ResourceRef SubjectIdRef SubjectRef tsTag tsAs_ActionRef tsAs_LiteralRef tsAs_ResourceRef tsAs_SubjectIdRef tsAs_SubjectRef)
end Union_ValueRef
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
  /-- `ValueRefActionRef` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_ValueRefActionRef (_x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefActionRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `ValueRefActionRef`: declared fields only, required fields present. -/
  def dec_Record_ValueRefActionRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefActionRef := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefActionRef)
  /-- `ValueRefActionRef` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_ValueRefActionRef (_x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefActionRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "ActionRef"))])
  /-- `ValueRefLiteralRef` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_ValueRefLiteralRef (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefLiteralRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("value", TsLean.Oracle.encUnknown x.value)])
  /-- `{rec}` → `ValueRefLiteralRef`: declared fields only, required fields present. -/
  def dec_Record_ValueRefLiteralRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefLiteralRef := do
    let fields ← TsLean.Oracle.recFields ["value"] v
    let f0 ← TsLean.Oracle.reqField fields "value" TsLean.Oracle.decUnknown
    pure ({ value := f0 } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefLiteralRef)
  /-- `ValueRefResourceRef` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_ValueRefResourceRef (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefResourceRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("path", TsLean.Oracle.encStr x.path)])
  /-- `{rec}` → `ValueRefResourceRef`: declared fields only, required fields present. -/
  def dec_Record_ValueRefResourceRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefResourceRef := do
    let fields ← TsLean.Oracle.recFields ["path"] v
    let f0 ← TsLean.Oracle.reqField fields "path" TsLean.Oracle.decStr
    pure ({ path := f0 } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefResourceRef)
  /-- `ValueRefResourceRef` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_ValueRefResourceRef (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefResourceRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "ResourceRef"))] ++ [("path", TsLean.Oracle.encStr x.path)])
  /-- `ValueRefSubjectIdRef` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_ValueRefSubjectIdRef (_x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefSubjectIdRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `ValueRefSubjectIdRef`: declared fields only, required fields present. -/
  def dec_Record_ValueRefSubjectIdRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefSubjectIdRef := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefSubjectIdRef)
  /-- `ValueRefSubjectIdRef` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_ValueRefSubjectIdRef (_x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefSubjectIdRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "SubjectIdRef"))])
  /-- `ValueRefSubjectRef` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_ValueRefSubjectRef (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefSubjectRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("path", TsLean.Oracle.encStr x.path)])
  /-- `{rec}` → `ValueRefSubjectRef`: declared fields only, required fields present. -/
  def dec_Record_ValueRefSubjectRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefSubjectRef := do
    let fields ← TsLean.Oracle.recFields ["path"] v
    let f0 ← TsLean.Oracle.reqField fields "path" TsLean.Oracle.decStr
    pure ({ path := f0 } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefSubjectRef)
  /-- `ValueRefSubjectRef` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_ValueRefSubjectRef (x : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefSubjectRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "SubjectRef"))] ++ [("path", TsLean.Oracle.encStr x.path)])
  /-- `ValueRef` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/
  def enc_Union_ValueRef : TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef → TsLean.TslValue
    | .ActionRef r => TsLean.TslValue.variant "ActionRef" (TsLeanCorpus.Apps.SchemaUnionWidening.Codec.enc_Record_ValueRefActionRef r)
    | .LiteralRef r => TsLean.TslValue.variant "LiteralRef" (TsLeanCorpus.Apps.SchemaUnionWidening.Codec.enc_Record_ValueRefLiteralRef r)
    | .ResourceRef r => TsLean.TslValue.variant "ResourceRef" (TsLeanCorpus.Apps.SchemaUnionWidening.Codec.enc_Record_ValueRefResourceRef r)
    | .SubjectIdRef r => TsLean.TslValue.variant "SubjectIdRef" (TsLeanCorpus.Apps.SchemaUnionWidening.Codec.enc_Record_ValueRefSubjectIdRef r)
    | .SubjectRef r => TsLean.TslValue.variant "SubjectRef" (TsLeanCorpus.Apps.SchemaUnionWidening.Codec.enc_Record_ValueRefSubjectRef r)
  /-- `{variant}` → `ValueRef`: an undeclared tag is malformed. -/
  def dec_Union_ValueRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef :=
    match v with
    | .variant "ActionRef" r => TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.ActionRef <$> TsLeanCorpus.Apps.SchemaUnionWidening.Codec.dec_Record_ValueRefActionRef r
    | .variant "LiteralRef" r => TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.LiteralRef <$> TsLeanCorpus.Apps.SchemaUnionWidening.Codec.dec_Record_ValueRefLiteralRef r
    | .variant "ResourceRef" r => TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.ResourceRef <$> TsLeanCorpus.Apps.SchemaUnionWidening.Codec.dec_Record_ValueRefResourceRef r
    | .variant "SubjectIdRef" r => TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.SubjectIdRef <$> TsLeanCorpus.Apps.SchemaUnionWidening.Codec.dec_Record_ValueRefSubjectIdRef r
    | .variant "SubjectRef" r => TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.SubjectRef <$> TsLeanCorpus.Apps.SchemaUnionWidening.Codec.dec_Record_ValueRefSubjectRef r
    | v => TsLean.Oracle.malformed "a variant of ValueRef" v
end TsLeanCorpus.Apps.SchemaUnionWidening.Codec

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- generated from apps/schema-union-widening.ts — do not edit
def action {ε : Type} : TsLean.JsResult ε TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef :=
  do
    return (TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.ActionRef ({ } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefActionRef))
def isPathRef {ε : Type} (ref : TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef) : TsLean.JsResult ε Bool :=
  do
    return (((TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.tsTag ref) == (TsLean.JsString.ofUtf16 "SubjectRef")) || ((TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.tsTag ref) == (TsLean.JsString.ofUtf16 "ResourceRef")))
def literal {ε : Type} (value : TsLean.Unknown) : TsLean.JsResult ε TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef :=
  do
    return (TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.LiteralRef ({ value := value } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefLiteralRef))
def refText {ε : Type} (ref : TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef) : TsLean.JsResult ε TsLean.JsString :=
  do
    if ((TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.tsTag ref) == (TsLean.JsString.ofUtf16 "SubjectRef")) then
      let ref_SubjectRef_1 ← (TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.tsAs_SubjectRef ref).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (TsLean.JsString.append (TsLean.JsString.ofUtf16 "subject.") ref_SubjectRef_1.path)
    else
      if ((TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.tsTag ref) == (TsLean.JsString.ofUtf16 "SubjectIdRef")) then
        return (TsLean.JsString.ofUtf16 "subject.id")
      else
        if ((TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.tsTag ref) == (TsLean.JsString.ofUtf16 "ResourceRef")) then
          let ref_ResourceRef_2 ← (TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.tsAs_ResourceRef ref).getDM (TsLean.failModel TsLean.ModelError.unsupported)
          return (TsLean.JsString.append (TsLean.JsString.ofUtf16 "resource.") ref_ResourceRef_2.path)
        else
          if ((TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.tsTag ref) == (TsLean.JsString.ofUtf16 "ActionRef")) then
            return (TsLean.JsString.ofUtf16 "action")
          else
            return (TsLean.JsString.ofUtf16 "literal")
def resource {ε : Type} (path : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef :=
  do
    return (TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.ResourceRef ({ path := path } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefResourceRef))
def subject {ε : Type} (path : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef :=
  do
    return (TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.SubjectRef ({ path := path } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefSubjectRef))
def subjectId {ε : Type} : TsLean.JsResult ε TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef :=
  do
    return (TsLeanCorpus.Apps.SchemaUnionWidening.Union_ValueRef.SubjectIdRef ({ } : TsLeanCorpus.Apps.SchemaUnionWidening.Record_ValueRefSubjectIdRef))
end TsLeanCorpus.Apps.SchemaUnionWidening

namespace TsLeanCorpus.Apps.SchemaUnionWidening
-- extern signatures for apps/schema-union-widening.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SchemaUnionWidening
