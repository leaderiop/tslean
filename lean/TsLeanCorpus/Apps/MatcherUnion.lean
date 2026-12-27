import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.MatcherUnion
-- generated from apps/matcher-union.ts — do not edit
/-- `ValueRefSubjectRef`: the canonical shape `Shape_path_447c30cb` (structural identity, T-P2-09-F4). -/
abbrev Record_ValueRefSubjectRef := TsLeanCorpus.Shapes.Shape_path_447c30cb
/-- `ValueRefSubjectIdRef`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_ValueRefSubjectIdRef := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `ValueRefResourceRef`: the canonical shape `Shape_path_447c30cb` (structural identity, T-P2-09-F4). -/
abbrev Record_ValueRefResourceRef := TsLeanCorpus.Shapes.Shape_path_447c30cb
/-- `ValueRefActionRef`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_ValueRefActionRef := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `ValueRefLiteralRef`: the canonical shape `Shape_value_b0489c83` (structural identity, T-P2-09-F4). -/
abbrev Record_ValueRefLiteralRef := TsLeanCorpus.Shapes.Shape_value_b0489c83
/-- `ValueRef`: the canonical shape `Union_ActionRef_LiteralRef_ResourceRef_Subject_2004ba93` (structural identity, T-P6-295). -/
abbrev Union_ValueRef := TsLeanCorpus.Shapes.Union_ActionRef_LiteralRef_ResourceRef_Subject_2004ba93
namespace Union_ValueRef
export TsLeanCorpus.Shapes.Union_ActionRef_LiteralRef_ResourceRef_Subject_2004ba93 (SubjectRef SubjectIdRef ResourceRef ActionRef LiteralRef tsTag tsAs_SubjectRef tsAs_SubjectIdRef tsAs_ResourceRef tsAs_ActionRef tsAs_LiteralRef)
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
  -- no codec for ValueRefLiteralRef: the field `value` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
  -- no codec for ValueRef: variant LiteralRef of ValueRef has no codec: the field `value` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
  -- no codec for MatcherEq: type ValueRef has no codec: variant LiteralRef of ValueRef has no codec: the field `value` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
  -- no codec for MatcherNeq: type ValueRef has no codec: variant LiteralRef of ValueRef has no codec: the field `value` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
  -- no codec for MatcherFieldMatch: type Matcher has no codec: variant Eq of Matcher has no codec: type ValueRef has no codec: variant LiteralRef of ValueRef has no codec: the field `value` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
  -- no codec for MatcherSomeMatch: type Matcher has no codec: variant Eq of Matcher has no codec: type ValueRef has no codec: variant LiteralRef of ValueRef has no codec: the field `value` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
  -- no codec for MatcherEveryMatch: type Matcher has no codec: variant Eq of Matcher has no codec: type ValueRef has no codec: variant LiteralRef of ValueRef has no codec: the field `value` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
  -- no codec for Matcher: variant Eq of Matcher has no codec: type ValueRef has no codec: variant LiteralRef of ValueRef has no codec: the field `value` holds a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)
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
