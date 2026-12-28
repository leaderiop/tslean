import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.MatcherUnion
-- generated from apps/matcher-union.ts — do not edit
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
/-- `MatcherEq`: the canonical shape `Shape_ref_4461bd1a` (structural identity, T-P2-09-F4). -/
abbrev Record_MatcherEq := TsLeanCorpus.Shapes.Shape_ref_4461bd1a
/-- `MatcherNeq`: the canonical shape `Shape_ref_4461bd1a` (structural identity, T-P2-09-F4). -/
abbrev Record_MatcherNeq := TsLeanCorpus.Shapes.Shape_ref_4461bd1a
/-- `MatcherExists`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_MatcherExists := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `MatcherGte`: the canonical shape `Shape_value_ef5b2e46` (structural identity, T-P2-09-F4). -/
abbrev Record_MatcherGte := TsLeanCorpus.Shapes.Shape_value_ef5b2e46
/-- `MatcherLt`: the canonical shape `Shape_value_ef5b2e46` (structural identity, T-P2-09-F4). -/
abbrev Record_MatcherLt := TsLeanCorpus.Shapes.Shape_value_ef5b2e46
mutual
  structure Record_MatcherFieldMatch where
    field : TsLean.JsString
    matcher : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher
  structure Record_MatcherSomeMatch where
    matcher : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher
  structure Record_MatcherEveryMatch where
    matcher : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher
  /-- `Matcher`: tagged union (tag `_tag`), one constructor per variant (T-P0-29). -/
  inductive Union_Matcher where
    | Eq (v : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEq)
    | Neq (v : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherNeq)
    | Exists (v : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherExists)
    | Gte (v : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherGte)
    | Lt (v : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherLt)
    | FieldMatch (v : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherFieldMatch)
    | SomeMatch (v : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherSomeMatch)
    | EveryMatch (v : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEveryMatch)
end
def Union_Matcher.tsTag : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher → TsLean.JsString
  | .Eq _ => (TsLean.JsString.ofUtf16 "Eq")
  | .Neq _ => (TsLean.JsString.ofUtf16 "Neq")
  | .Exists _ => (TsLean.JsString.ofUtf16 "Exists")
  | .Gte _ => (TsLean.JsString.ofUtf16 "Gte")
  | .Lt _ => (TsLean.JsString.ofUtf16 "Lt")
  | .FieldMatch _ => (TsLean.JsString.ofUtf16 "FieldMatch")
  | .SomeMatch _ => (TsLean.JsString.ofUtf16 "SomeMatch")
  | .EveryMatch _ => (TsLean.JsString.ofUtf16 "EveryMatch")
def Union_Matcher.tsAs_Eq : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher → Option TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEq
  | .Eq v => some v
  | _ => none
def Union_Matcher.tsAs_Neq : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher → Option TsLeanCorpus.Apps.MatcherUnion.Record_MatcherNeq
  | .Neq v => some v
  | _ => none
def Union_Matcher.tsAs_Exists : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher → Option TsLeanCorpus.Apps.MatcherUnion.Record_MatcherExists
  | .Exists v => some v
  | _ => none
def Union_Matcher.tsAs_Gte : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher → Option TsLeanCorpus.Apps.MatcherUnion.Record_MatcherGte
  | .Gte v => some v
  | _ => none
def Union_Matcher.tsAs_Lt : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher → Option TsLeanCorpus.Apps.MatcherUnion.Record_MatcherLt
  | .Lt v => some v
  | _ => none
def Union_Matcher.tsAs_FieldMatch : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher → Option TsLeanCorpus.Apps.MatcherUnion.Record_MatcherFieldMatch
  | .FieldMatch v => some v
  | _ => none
def Union_Matcher.tsAs_SomeMatch : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher → Option TsLeanCorpus.Apps.MatcherUnion.Record_MatcherSomeMatch
  | .SomeMatch v => some v
  | _ => none
def Union_Matcher.tsAs_EveryMatch : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher → Option TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEveryMatch
  | .EveryMatch v => some v
  | _ => none
/-- `EnumEqEveryMatchExistsFieldMatchGteLtNeqSomeMatch`: a union of string literals (Eq | EveryMatch | Exists | FieldMatch | Gte | Lt | Neq | SomeMatch). -/
abbrev Enum_EnumEqEveryMatchExistsFieldMatchGteLtNeqSomeMatch := TsLean.JsString
/-- `EnumEqEveryMatchExistsGteLtNeqSomeMatch`: a union of string literals (Eq | EveryMatch | Exists | Gte | Lt | Neq | SomeMatch). -/
abbrev Enum_EnumEqEveryMatchExistsGteLtNeqSomeMatch := TsLean.JsString
/-- `EnumEqEveryMatchExistsGteLtNeq`: a union of string literals (Eq | EveryMatch | Exists | Gte | Lt | Neq). -/
abbrev Enum_EnumEqEveryMatchExistsGteLtNeq := TsLean.JsString
/-- `EnumActionRefLiteralRefResourceRefSubjectIdRefSubjectRef`: a union of string literals (ActionRef | LiteralRef | ResourceRef | SubjectIdRef | SubjectRef). -/
abbrev Enum_EnumActionRefLiteralRefResourceRefSubjectIdRefSubjectRef := TsLean.JsString
end TsLeanCorpus.Apps.MatcherUnion

namespace TsLeanCorpus.Apps.MatcherUnion.Codec
  -- codecs of apps/matcher-union.ts's records and unions (T-VAL-05) — do not edit
  /-- `ValueRefActionRef` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_ValueRefActionRef (_x : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefActionRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `ValueRefActionRef`: declared fields only, required fields present. -/
  def dec_Record_ValueRefActionRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefActionRef := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefActionRef)
  /-- `ValueRefActionRef` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_ValueRefActionRef (_x : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefActionRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "ActionRef"))])
  /-- `ValueRefLiteralRef` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_ValueRefLiteralRef (x : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefLiteralRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("value", TsLean.Oracle.encUnknown x.value)])
  /-- `{rec}` → `ValueRefLiteralRef`: declared fields only, required fields present. -/
  def dec_Record_ValueRefLiteralRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefLiteralRef := do
    let fields ← TsLean.Oracle.recFields ["value"] v
    let f0 ← TsLean.Oracle.reqField fields "value" TsLean.Oracle.decUnknown
    pure ({ value := f0 } : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefLiteralRef)
  /-- `ValueRefResourceRef` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_ValueRefResourceRef (x : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefResourceRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("path", TsLean.Oracle.encStr x.path)])
  /-- `{rec}` → `ValueRefResourceRef`: declared fields only, required fields present. -/
  def dec_Record_ValueRefResourceRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefResourceRef := do
    let fields ← TsLean.Oracle.recFields ["path"] v
    let f0 ← TsLean.Oracle.reqField fields "path" TsLean.Oracle.decStr
    pure ({ path := f0 } : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefResourceRef)
  /-- `ValueRefResourceRef` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_ValueRefResourceRef (x : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefResourceRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "ResourceRef"))] ++ [("path", TsLean.Oracle.encStr x.path)])
  /-- `ValueRefSubjectIdRef` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_ValueRefSubjectIdRef (_x : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefSubjectIdRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `ValueRefSubjectIdRef`: declared fields only, required fields present. -/
  def dec_Record_ValueRefSubjectIdRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefSubjectIdRef := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefSubjectIdRef)
  /-- `ValueRefSubjectIdRef` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_ValueRefSubjectIdRef (_x : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefSubjectIdRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "SubjectIdRef"))])
  /-- `ValueRefSubjectRef` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_ValueRefSubjectRef (x : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefSubjectRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("path", TsLean.Oracle.encStr x.path)])
  /-- `{rec}` → `ValueRefSubjectRef`: declared fields only, required fields present. -/
  def dec_Record_ValueRefSubjectRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefSubjectRef := do
    let fields ← TsLean.Oracle.recFields ["path"] v
    let f0 ← TsLean.Oracle.reqField fields "path" TsLean.Oracle.decStr
    pure ({ path := f0 } : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefSubjectRef)
  /-- `ValueRefSubjectRef` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_ValueRefSubjectRef (x : TsLeanCorpus.Apps.MatcherUnion.Record_ValueRefSubjectRef) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "SubjectRef"))] ++ [("path", TsLean.Oracle.encStr x.path)])
  /-- `ValueRef` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/
  def enc_Union_ValueRef : TsLeanCorpus.Apps.MatcherUnion.Union_ValueRef → TsLean.TslValue
    | .ActionRef r => TsLean.TslValue.variant "ActionRef" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_ValueRefActionRef r)
    | .LiteralRef r => TsLean.TslValue.variant "LiteralRef" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_ValueRefLiteralRef r)
    | .ResourceRef r => TsLean.TslValue.variant "ResourceRef" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_ValueRefResourceRef r)
    | .SubjectIdRef r => TsLean.TslValue.variant "SubjectIdRef" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_ValueRefSubjectIdRef r)
    | .SubjectRef r => TsLean.TslValue.variant "SubjectRef" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_ValueRefSubjectRef r)
  /-- `{variant}` → `ValueRef`: an undeclared tag is malformed. -/
  def dec_Union_ValueRef (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Union_ValueRef :=
    match v with
    | .variant "ActionRef" r => TsLeanCorpus.Apps.MatcherUnion.Union_ValueRef.ActionRef <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_ValueRefActionRef r
    | .variant "LiteralRef" r => TsLeanCorpus.Apps.MatcherUnion.Union_ValueRef.LiteralRef <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_ValueRefLiteralRef r
    | .variant "ResourceRef" r => TsLeanCorpus.Apps.MatcherUnion.Union_ValueRef.ResourceRef <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_ValueRefResourceRef r
    | .variant "SubjectIdRef" r => TsLeanCorpus.Apps.MatcherUnion.Union_ValueRef.SubjectIdRef <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_ValueRefSubjectIdRef r
    | .variant "SubjectRef" r => TsLeanCorpus.Apps.MatcherUnion.Union_ValueRef.SubjectRef <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_ValueRefSubjectRef r
    | v => TsLean.Oracle.malformed "a variant of ValueRef" v
  /-- `MatcherEq` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_MatcherEq (x : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEq) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("ref", TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Union_ValueRef x.ref)])
  /-- `{rec}` → `MatcherEq`: declared fields only, required fields present. -/
  def dec_Record_MatcherEq (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEq := do
    let fields ← TsLean.Oracle.recFields ["ref"] v
    let f0 ← TsLean.Oracle.reqField fields "ref" TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Union_ValueRef
    pure ({ ref := f0 } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEq)
  /-- `MatcherNeq` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_MatcherNeq (x : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherNeq) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("ref", TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Union_ValueRef x.ref)])
  /-- `{rec}` → `MatcherNeq`: declared fields only, required fields present. -/
  def dec_Record_MatcherNeq (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_MatcherNeq := do
    let fields ← TsLean.Oracle.recFields ["ref"] v
    let f0 ← TsLean.Oracle.reqField fields "ref" TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Union_ValueRef
    pure ({ ref := f0 } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherNeq)
  /-- `MatcherExists` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_MatcherExists (_x : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherExists) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `MatcherExists`: declared fields only, required fields present. -/
  def dec_Record_MatcherExists (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_MatcherExists := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherExists)
  /-- `MatcherExists` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_MatcherExists (_x : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherExists) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Exists"))])
  /-- `MatcherGte` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_MatcherGte (x : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherGte) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("value", TsLean.Oracle.encNum x.value)])
  /-- `{rec}` → `MatcherGte`: declared fields only, required fields present. -/
  def dec_Record_MatcherGte (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_MatcherGte := do
    let fields ← TsLean.Oracle.recFields ["value"] v
    let f0 ← TsLean.Oracle.reqField fields "value" TsLean.Oracle.decNum
    pure ({ value := f0 } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherGte)
  /-- `MatcherGte` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_MatcherGte (x : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherGte) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Gte"))] ++ [("value", TsLean.Oracle.encNum x.value)])
  /-- `MatcherLt` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_MatcherLt (x : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherLt) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("value", TsLean.Oracle.encNum x.value)])
  /-- `{rec}` → `MatcherLt`: declared fields only, required fields present. -/
  def dec_Record_MatcherLt (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_MatcherLt := do
    let fields ← TsLean.Oracle.recFields ["value"] v
    let f0 ← TsLean.Oracle.reqField fields "value" TsLean.Oracle.decNum
    pure ({ value := f0 } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherLt)
  /-- `MatcherLt` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_MatcherLt (x : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherLt) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Lt"))] ++ [("value", TsLean.Oracle.encNum x.value)])
  mutual
    /-- `MatcherFieldMatch` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_MatcherFieldMatch (x : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherFieldMatch) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("field", TsLean.Oracle.encStr x.field)] ++ [("matcher", TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Union_Matcher x.matcher)])
    /-- `{rec}` → `MatcherFieldMatch`: declared fields only, required fields present. -/
    partial def dec_Record_MatcherFieldMatch (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_MatcherFieldMatch := do
      let fields ← TsLean.Oracle.recFields ["field", "matcher"] v
      let f0 ← TsLean.Oracle.reqField fields "field" TsLean.Oracle.decStr
      let f1 ← TsLean.Oracle.reqField fields "matcher" TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Union_Matcher
      pure ({ field := f0, matcher := f1 } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherFieldMatch)
    /-- `MatcherSomeMatch` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_MatcherSomeMatch (x : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherSomeMatch) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("matcher", TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Union_Matcher x.matcher)])
    /-- `{rec}` → `MatcherSomeMatch`: declared fields only, required fields present. -/
    partial def dec_Record_MatcherSomeMatch (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_MatcherSomeMatch := do
      let fields ← TsLean.Oracle.recFields ["matcher"] v
      let f0 ← TsLean.Oracle.reqField fields "matcher" TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Union_Matcher
      pure ({ matcher := f0 } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherSomeMatch)
    /-- `MatcherEveryMatch` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_MatcherEveryMatch (x : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEveryMatch) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("matcher", TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Union_Matcher x.matcher)])
    /-- `{rec}` → `MatcherEveryMatch`: declared fields only, required fields present. -/
    partial def dec_Record_MatcherEveryMatch (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEveryMatch := do
      let fields ← TsLean.Oracle.recFields ["matcher"] v
      let f0 ← TsLean.Oracle.reqField fields "matcher" TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Union_Matcher
      pure ({ matcher := f0 } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEveryMatch)
    /-- `Matcher` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/
    partial def enc_Union_Matcher : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher → TsLean.TslValue
      | .Eq r => TsLean.TslValue.variant "Eq" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_MatcherEq r)
      | .Neq r => TsLean.TslValue.variant "Neq" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_MatcherNeq r)
      | .Exists r => TsLean.TslValue.variant "Exists" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_MatcherExists r)
      | .Gte r => TsLean.TslValue.variant "Gte" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_MatcherGte r)
      | .Lt r => TsLean.TslValue.variant "Lt" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_MatcherLt r)
      | .FieldMatch r => TsLean.TslValue.variant "FieldMatch" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_MatcherFieldMatch r)
      | .SomeMatch r => TsLean.TslValue.variant "SomeMatch" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_MatcherSomeMatch r)
      | .EveryMatch r => TsLean.TslValue.variant "EveryMatch" (TsLeanCorpus.Apps.MatcherUnion.Codec.enc_Record_MatcherEveryMatch r)
    /-- `{variant}` → `Matcher`: an undeclared tag is malformed. -/
    partial def dec_Union_Matcher (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherUnion.Union_Matcher :=
      match v with
      | .variant "Eq" r => TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.Eq <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_MatcherEq r
      | .variant "Neq" r => TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.Neq <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_MatcherNeq r
      | .variant "Exists" r => TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.Exists <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_MatcherExists r
      | .variant "Gte" r => TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.Gte <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_MatcherGte r
      | .variant "Lt" r => TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.Lt <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_MatcherLt r
      | .variant "FieldMatch" r => TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.FieldMatch <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_MatcherFieldMatch r
      | .variant "SomeMatch" r => TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.SomeMatch <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_MatcherSomeMatch r
      | .variant "EveryMatch" r => TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.EveryMatch <$> TsLeanCorpus.Apps.MatcherUnion.Codec.dec_Record_MatcherEveryMatch r
      | v => TsLean.Oracle.malformed "a variant of Matcher" v
  end
end TsLeanCorpus.Apps.MatcherUnion.Codec

namespace TsLeanCorpus.Apps.MatcherUnion
-- generated from apps/matcher-union.ts — do not edit
def eq {ε : Type} (ref : TsLeanCorpus.Apps.MatcherUnion.Union_ValueRef) : TsLean.JsResult ε TsLeanCorpus.Apps.MatcherUnion.Union_Matcher :=
  do
    return (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.Eq ({ ref := ref } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEq))
def everyMatch {ε : Type} (matcher : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher) : TsLean.JsResult ε TsLeanCorpus.Apps.MatcherUnion.Union_Matcher :=
  do
    return (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.EveryMatch ({ matcher := matcher } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherEveryMatch))
def «exists» {ε : Type} : TsLean.JsResult ε TsLeanCorpus.Apps.MatcherUnion.Union_Matcher :=
  do
    return (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.Exists ({ } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherExists))
def fieldMatch {ε : Type} (field : TsLean.JsString) (matcher : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher) : TsLean.JsResult ε TsLeanCorpus.Apps.MatcherUnion.Union_Matcher :=
  do
    return (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.FieldMatch ({ field := field, matcher := matcher } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherFieldMatch))
def fieldMatchField {ε : Type} (m : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher) : TsLean.JsResult ε TsLean.JsString :=
  do
    if ((TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsTag m) == (TsLean.JsString.ofUtf16 "FieldMatch")) then
      let m_FieldMatch_1 ← (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsAs_FieldMatch m).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return m_FieldMatch_1.field
    else
      return (TsLean.JsString.ofUtf16 "")
def gte {ε : Type} (value : TsLean.JsNum) : TsLean.JsResult ε TsLeanCorpus.Apps.MatcherUnion.Union_Matcher :=
  do
    return (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.Gte ({ value := value } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherGte))
def isLeafMatcher {ε : Type} (m : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher) : TsLean.JsResult ε Bool :=
  do
    if ((TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsTag m) == (TsLean.JsString.ofUtf16 "FieldMatch")) then
      return false
    else
      if ((TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsTag m) == (TsLean.JsString.ofUtf16 "SomeMatch")) then
        return false
      else
        if ((TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsTag m) == (TsLean.JsString.ofUtf16 "EveryMatch")) then
          return false
        else
          return true
def lt {ε : Type} (value : TsLean.JsNum) : TsLean.JsResult ε TsLeanCorpus.Apps.MatcherUnion.Union_Matcher :=
  do
    return (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.Lt ({ value := value } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherLt))
def matcherDepth {ε : Type} (m : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher) : TsLean.JsResult ε TsLean.JsNum :=
  do
    if ((TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsTag m) == (TsLean.JsString.ofUtf16 "FieldMatch")) then
      let m_FieldMatch_2 ← (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsAs_FieldMatch m).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let matcherDepth_3 ← TsLeanCorpus.Apps.MatcherUnion.matcherDepth m_FieldMatch_2.matcher
      let add_4 ← TsLean.JsNum.add (TsLean.JsNum.int 1) matcherDepth_3
      return add_4
    else
      if ((TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsTag m) == (TsLean.JsString.ofUtf16 "SomeMatch")) then
        let m_SomeMatch_5 ← (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsAs_SomeMatch m).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let matcherDepth_6 ← TsLeanCorpus.Apps.MatcherUnion.matcherDepth m_SomeMatch_5.matcher
        let add_7 ← TsLean.JsNum.add (TsLean.JsNum.int 1) matcherDepth_6
        return add_7
      else
        if ((TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsTag m) == (TsLean.JsString.ofUtf16 "EveryMatch")) then
          let m_EveryMatch_8 ← (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsAs_EveryMatch m).getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let matcherDepth_9 ← TsLeanCorpus.Apps.MatcherUnion.matcherDepth m_EveryMatch_8.matcher
          let add_10 ← TsLean.JsNum.add (TsLean.JsNum.int 1) matcherDepth_9
          return add_10
        else
          return (TsLean.JsNum.int 0)
partial_fixpoint
def matcherKind {ε : Type} (m : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher) : TsLean.JsResult ε TsLean.JsString :=
  do
    let switch_11 := (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.tsTag m)
    let sel_12 ← _root_.List.findSomeM? (fun x => x ()) [
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "Eq")) then some 0 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "Neq")) then some 1 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "Exists")) then some 2 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "Gte")) then some 3 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "Lt")) then some 4 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "FieldMatch")) then some 5 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "SomeMatch")) then some 6 else none),
        fun (_ : Unit) => do
          pure (if (switch_11 == (TsLean.JsString.ofUtf16 "EveryMatch")) then some 7 else none)]
    match sel_12 with
    | some 0 =>
        return (TsLean.JsString.ofUtf16 "eq")
    | some 1 =>
        return (TsLean.JsString.ofUtf16 "neq")
    | some 2 =>
        return (TsLean.JsString.ofUtf16 "exists")
    | some 3 =>
        return (TsLean.JsString.ofUtf16 "gte")
    | some 4 =>
        return (TsLean.JsString.ofUtf16 "lt")
    | some 5 =>
        return (TsLean.JsString.ofUtf16 "field")
    | some 6 =>
        return (TsLean.JsString.ofUtf16 "some")
    | some 7 =>
        return (TsLean.JsString.ofUtf16 "every")
    | _ =>
        pure ()
    TsLean.failModel TsLean.ModelError.unsupported
def neq {ε : Type} (ref : TsLeanCorpus.Apps.MatcherUnion.Union_ValueRef) : TsLean.JsResult ε TsLeanCorpus.Apps.MatcherUnion.Union_Matcher :=
  do
    return (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.Neq ({ ref := ref } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherNeq))
def someMatch {ε : Type} (matcher : TsLeanCorpus.Apps.MatcherUnion.Union_Matcher) : TsLean.JsResult ε TsLeanCorpus.Apps.MatcherUnion.Union_Matcher :=
  do
    return (TsLeanCorpus.Apps.MatcherUnion.Union_Matcher.SomeMatch ({ matcher := matcher } : TsLeanCorpus.Apps.MatcherUnion.Record_MatcherSomeMatch))
end TsLeanCorpus.Apps.MatcherUnion

namespace TsLeanCorpus.Apps.MatcherUnion
-- extern signatures for apps/matcher-union.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.MatcherUnion
