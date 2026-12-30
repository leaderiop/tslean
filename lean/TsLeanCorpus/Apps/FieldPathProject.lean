import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.FieldPathProject
-- generated from apps/field-path-project.ts — do not edit
/-- `EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined`: a union of string literals (bigint | boolean | function | number | object | string | symbol | undefined). -/
abbrev Enum_EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined := TsLean.JsString
/-- `Record-2d9b305be449`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_Recordᵤ002D2d9b305be449 := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
end TsLeanCorpus.Apps.FieldPathProject

namespace TsLeanCorpus.Apps.FieldPathProject.Codec
  -- codecs of apps/field-path-project.ts's records and unions (T-VAL-05) — do not edit
  /-- `Record-2d9b305be449` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Recordᵤ002D2d9b305be449 (_x : TsLeanCorpus.Apps.FieldPathProject.Record_Recordᵤ002D2d9b305be449) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `Record-2d9b305be449`: declared fields only, required fields present. -/
  def dec_Record_Recordᵤ002D2d9b305be449 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.FieldPathProject.Record_Recordᵤ002D2d9b305be449 := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.FieldPathProject.Record_Recordᵤ002D2d9b305be449)
end TsLeanCorpus.Apps.FieldPathProject.Codec

namespace TsLeanCorpus.Apps.FieldPathProject
-- generated from apps/field-path-project.ts — do not edit
def grantsWhole {ε : Type} (tails : (List (List TsLean.JsString))) : TsLean.JsResult ε Bool :=
  do
    let someM_2 ← TsLean.Array.someM (fun (tail : (List TsLean.JsString)) => do
        let eq_1 ← TsLean.JsNum.strictEq (TsLean.Array.length tail) (TsLean.JsNum.int 0)
        pure eq_1) tails
    let or_5 ← if someM_2 then do
        pure true
      else do
        let someM_4 ← TsLean.Array.someM (fun (tail : (List TsLean.JsString)) => do
            let eq_3 ← TsLean.JsNum.strictEq (TsLean.Array.length tail) (TsLean.JsNum.int 1)
            pure ((if eq_3 then TsLean.Array.getIndex tail (TsLean.JsNum.int 0) else (some (TsLean.JsString.ofUtf16 ""))) == (TsLean.JsString.ofUtf16 "**"))) tails
        pure someM_4
    return or_5
def groupByHead {ε : Type} (tails : (List (List TsLean.JsString))) : TsLean.JsResult ε (TsLean.JsMap (List (List TsLean.JsString))) :=
  do
    let mut groups := (TsLean.JsMap.empty : (TsLean.JsMap (List (List TsLean.JsString))))
    for tail in tails do
      let head := TsLean.Array.getIndex tail (TsLean.JsNum.int 0)
      if (head).isNone then
        continue
      let slice_6 ← TsLean.Array.slice tail (TsLean.JsNum.int 1) (TsLean.Array.length tail)
      let rest := slice_6
      let head_some_7 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let existing := (TsLean.JsMap.get groups (TsLean.JsKey.str head_some_7))
      if (existing).isNone then
        let head_some_8 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        groups := (TsLean.JsMap.set groups (TsLean.JsKey.str head_some_8) (TsLean.List.ofArray [rest]))
      else
        let head_some_9 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let existing_some_10 ← existing.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        groups := (TsLean.JsMap.set groups (TsLean.JsKey.str head_some_9) (existing_some_10 ++ (TsLean.List.ofArray [rest])))
    return groups
def isPlainObject {ε : Type} (value : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return ((((TsLean.Unknown.typeOf value) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull value))) && (!(TsLean.Unknown.isArray value)))
def projectRec {ε : Type} (value : (TsLean.JsMap TsLean.Unknown)) (tails : (List (List TsLean.JsString))) : TsLean.JsResult ε (Option (TsLean.JsMap TsLean.Unknown)) :=
  do
    TsLean.mayNotEnd
    let grantsWhole_11 ← TsLeanCorpus.Apps.FieldPathProject.grantsWhole tails
    if grantsWhole_11 then
      return (some value)
    if ((true && true) && (!false)) then
      let filterM_15 ← TsLean.Array.filterM (fun (t : (List TsLean.JsString)) => do
          let eq_12 ← TsLean.JsNum.strictEq (TsLean.Array.length t) (TsLean.JsNum.int 1)
          let and_14 ← if ((if eq_12 then TsLean.Array.getIndex t (TsLean.JsNum.int 0) else (some (TsLean.JsString.ofUtf16 ""))) != (TsLean.JsString.ofUtf16 "*")) then do
              let eq_13 ← TsLean.JsNum.strictEq (TsLean.Array.length t) (TsLean.JsNum.int 1)
              pure ((if eq_13 then TsLean.Array.getIndex t (TsLean.JsNum.int 0) else (some (TsLean.JsString.ofUtf16 ""))) != (TsLean.JsString.ofUtf16 "**"))
            else do
              pure false
          pure and_14) tails
      let groupByHead_16 ← TsLeanCorpus.Apps.FieldPathProject.groupByHead filterM_15
      let deeper := groupByHead_16
      let someM_18 ← TsLean.Array.someM (fun (t : (List TsLean.JsString)) => do
          let eq_17 ← TsLean.JsNum.strictEq (TsLean.Array.length t) (TsLean.JsNum.int 1)
          pure ((if eq_17 then TsLean.Array.getIndex t (TsLean.JsNum.int 0) else (some (TsLean.JsString.ofUtf16 ""))) == (TsLean.JsString.ofUtf16 "*"))) tails
      let starOne := someM_18
      let mapM_30 ← TsLean.Array.mapM (fun (pat' : (TsLean.JsString × TsLean.Unknown)) => do
          let key := pat'.1
          let child := pat'.2
          let childTails := (TsLean.JsMap.get deeper (TsLean.JsKey.str key))
          if (childTails).isNone then
            return (if starOne then (some (key, (if ((((TsLean.Unknown.typeOf child) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull child))) && (!(TsLean.Unknown.isArray child))) then (TsLean.Unknown.obj (TsLean.JsMap.ownEntries (TsLean.JsMap.fromEntries (TsLean.List.ofArray [] : (List (TsLean.JsString × TsLean.Unknown)))))) else child))) else none)
          let childTails_some_19 ← childTails.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let grantsWhole_20 ← TsLeanCorpus.Apps.FieldPathProject.grantsWhole childTails_some_19
          if grantsWhole_20 then
            return (some (key, child))
          if (!((((TsLean.Unknown.typeOf child) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull child))) && (!(TsLean.Unknown.isArray child)))) then
            return (if starOne then (some (key, child)) else none)
          let isPlainObject_21 ← TsLeanCorpus.Apps.FieldPathProject.isPlainObject child
          if isPlainObject_21 then
            let child_kind_22 ← (TsLean.Unknown.asObj child).getDM (TsLean.failModel TsLean.ModelError.unsupported)
            let childTails_some_23 ← childTails.getDM (TsLean.failModel TsLean.ModelError.unsupported)
            let projectRec_24 ← TsLeanCorpus.Apps.FieldPathProject.projectRec child_kind_22 childTails_some_23
            let projected := projectRec_24
            if (projected).isNone then
              return (if starOne then (some (match (key, (TsLean.JsMap.fromEntries (TsLean.List.ofArray [] : (List (TsLean.JsString × TsLean.Unknown))))) with | (e_25, e_26) => (e_25, (TsLean.Unknown.obj (TsLean.JsMap.ownEntries e_26))))) else none)
            let projected_some_27 ← projected.getDM (TsLean.failModel TsLean.ModelError.unsupported)
            return (some (match (key, projected_some_27) with | (e_28, e_29) => (e_28, (TsLean.Unknown.obj (TsLean.JsMap.ownEntries e_29)))))
          return (if starOne then (some (key, child)) else none)) (TsLean.JsMap.ownEntries value)
      let filterM_31 ← TsLean.Array.filterM (fun (entry : (Option (TsLean.JsString × TsLean.Unknown))) => do
          pure (!(entry).isNone)) mapM_30
      let present_33 ← TsLean.Array.mapM (fun kept_32 => kept_32.getDM (TsLean.failModel TsLean.ModelError.unsupported)) filterM_31
      let entries := present_33
      let eq_34 ← TsLean.JsNum.strictEq (TsLean.Array.length entries) (TsLean.JsNum.int 0)
      return (if eq_34 then none else (some (TsLean.JsMap.fromEntries entries)))
    return none
partial_fixpoint
def project {ε : Type} (data : (TsLean.JsMap TsLean.Unknown)) (specs : (List TsLean.JsString)) : TsLean.JsResult ε (TsLean.JsMap TsLean.Unknown) :=
  do
    let mapM_36 ← TsLean.Array.mapM (fun (s : TsLean.JsString) => do
        let split_35 ← TsLean.JsString.split s (some (TsLean.JsString.ofUtf16 ".")) none
        pure split_35) specs
    let projectRec_37 ← TsLeanCorpus.Apps.FieldPathProject.projectRec data mapM_36
    let result := projectRec_37
    if (result).isNone then
      return (TsLean.JsMap.fromEntries (TsLean.List.ofArray [] : (List (TsLean.JsString × TsLean.Unknown))))
    let result_some_38 ← result.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    return result_some_38
end TsLeanCorpus.Apps.FieldPathProject

namespace TsLeanCorpus.Apps.FieldPathProject
-- extern signatures for apps/field-path-project.ts (T-P2-07 regeneration)
-- extern x:es/Map#prototype.set
end TsLeanCorpus.Apps.FieldPathProject
