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
def groupByHead (tails : (List (List TsLean.JsString))) : TsLean.JsResult TsLean.TslValue (TsLean.JsMap (List (List TsLean.JsString))) :=
  do
    let mut groups := (TsLean.JsMap.empty : (TsLean.JsMap (List (List TsLean.JsString))))
    for tail in tails do
      let head := TsLean.Array.getIndex tail (TsLean.JsNum.int 0)
      if (head).isNone then
        continue
      let slice_6 ← TsLean.Array.slice tail (TsLean.JsNum.int 1) (TsLean.Array.length tail)
      let rest := slice_6
      let head_some_7 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let es_Map_prototype_get_8 ← TsLeanCorpus.External.ext_es_Map_prototype_get_f5d10786 groups head_some_7
      let existing := es_Map_prototype_get_8
      if (existing).isNone then
        let head_some_9 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        groups := (TsLean.JsMap.set groups (TsLean.JsKey.str head_some_9) (TsLean.List.ofArray [rest]))
      else
        let head_some_10 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let existing_some_11 ← existing.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        groups := (TsLean.JsMap.set groups (TsLean.JsKey.str head_some_10) (existing_some_11 ++ (TsLean.List.ofArray [rest])))
    return groups
def isPlainObject {ε : Type} (value : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return ((((TsLean.Unknown.typeOf value) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull value))) && (!(TsLean.Unknown.isArray value)))
def projectRec (value : (TsLean.JsMap TsLean.Unknown)) (tails : (List (List TsLean.JsString))) : TsLean.JsResult TsLean.TslValue (Option (TsLean.JsMap TsLean.Unknown)) :=
  do
    let grantsWhole_12 ← TsLeanCorpus.Apps.FieldPathProject.grantsWhole tails
    if grantsWhole_12 then
      return (some value)
    if ((true && true) && (!false)) then
      let filterM_16 ← TsLean.Array.filterM (fun (t : (List TsLean.JsString)) => do
          let eq_13 ← TsLean.JsNum.strictEq (TsLean.Array.length t) (TsLean.JsNum.int 1)
          let and_15 ← if ((if eq_13 then TsLean.Array.getIndex t (TsLean.JsNum.int 0) else (some (TsLean.JsString.ofUtf16 ""))) != (TsLean.JsString.ofUtf16 "*")) then do
              let eq_14 ← TsLean.JsNum.strictEq (TsLean.Array.length t) (TsLean.JsNum.int 1)
              pure ((if eq_14 then TsLean.Array.getIndex t (TsLean.JsNum.int 0) else (some (TsLean.JsString.ofUtf16 ""))) != (TsLean.JsString.ofUtf16 "**"))
            else do
              pure false
          pure and_15) tails
      let groupByHead_17 ← TsLeanCorpus.Apps.FieldPathProject.groupByHead filterM_16
      let deeper := groupByHead_17
      let someM_19 ← TsLean.Array.someM (fun (t : (List TsLean.JsString)) => do
          let eq_18 ← TsLean.JsNum.strictEq (TsLean.Array.length t) (TsLean.JsNum.int 1)
          pure ((if eq_18 then TsLean.Array.getIndex t (TsLean.JsNum.int 0) else (some (TsLean.JsString.ofUtf16 ""))) == (TsLean.JsString.ofUtf16 "*"))) tails
      let starOne := someM_19
      let mapM_32 ← TsLean.Array.mapM (fun (pat' : (TsLean.JsString × TsLean.Unknown)) => do
          let key := pat'.1
          let child := pat'.2
          let es_ReadonlyMap_prototype_get_20 ← TsLeanCorpus.External.ext_es_ReadonlyMap_prototype_get_f5d10786 deeper key
          let childTails := es_ReadonlyMap_prototype_get_20
          if (childTails).isNone then
            return (if starOne then (some (key, (if ((((TsLean.Unknown.typeOf child) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull child))) && (!(TsLean.Unknown.isArray child))) then (TsLean.Unknown.obj (TsLean.JsMap.ownEntries (TsLean.JsMap.fromEntries (TsLean.List.ofArray [] : (List (TsLean.JsString × TsLean.Unknown)))))) else child))) else none)
          let childTails_some_21 ← childTails.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let grantsWhole_22 ← TsLeanCorpus.Apps.FieldPathProject.grantsWhole childTails_some_21
          if grantsWhole_22 then
            return (some (key, child))
          if (!((((TsLean.Unknown.typeOf child) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull child))) && (!(TsLean.Unknown.isArray child)))) then
            return (if starOne then (some (key, child)) else none)
          let isPlainObject_23 ← TsLeanCorpus.Apps.FieldPathProject.isPlainObject child
          if isPlainObject_23 then
            let child_kind_24 ← (TsLean.Unknown.asObj child).getDM (TsLean.failModel TsLean.ModelError.unsupported)
            let childTails_some_25 ← childTails.getDM (TsLean.failModel TsLean.ModelError.unsupported)
            let projectRec_26 ← TsLeanCorpus.Apps.FieldPathProject.projectRec child_kind_24 childTails_some_25
            let projected := projectRec_26
            if (projected).isNone then
              return (if starOne then (some (match (key, (TsLean.JsMap.fromEntries (TsLean.List.ofArray [] : (List (TsLean.JsString × TsLean.Unknown))))) with | (e_27, e_28) => (e_27, (TsLean.Unknown.obj (TsLean.JsMap.ownEntries e_28))))) else none)
            let projected_some_29 ← projected.getDM (TsLean.failModel TsLean.ModelError.unsupported)
            return (some (match (key, projected_some_29) with | (e_30, e_31) => (e_30, (TsLean.Unknown.obj (TsLean.JsMap.ownEntries e_31)))))
          return (if starOne then (some (key, child)) else none)) (TsLean.JsMap.ownEntries value)
      let filterM_33 ← TsLean.Array.filterM (fun (entry : (Option (TsLean.JsString × TsLean.Unknown))) => do
          pure (!(entry).isNone)) mapM_32
      let present_35 ← TsLean.Array.mapM (fun kept_34 => kept_34.getDM (TsLean.failModel TsLean.ModelError.unsupported)) filterM_33
      let entries := present_35
      let eq_36 ← TsLean.JsNum.strictEq (TsLean.Array.length entries) (TsLean.JsNum.int 0)
      return (if eq_36 then none else (some (TsLean.JsMap.fromEntries entries)))
    return none
partial_fixpoint
def project (data : (TsLean.JsMap TsLean.Unknown)) (specs : (List TsLean.JsString)) : TsLean.JsResult TsLean.TslValue (TsLean.JsMap TsLean.Unknown) :=
  do
    let mapM_38 ← TsLean.Array.mapM (fun (s : TsLean.JsString) => do
        let split_37 ← TsLean.JsString.split s (some (TsLean.JsString.ofUtf16 ".")) none
        pure split_37) specs
    let projectRec_39 ← TsLeanCorpus.Apps.FieldPathProject.projectRec data mapM_38
    let result := projectRec_39
    if (result).isNone then
      return (TsLean.JsMap.fromEntries (TsLean.List.ofArray [] : (List (TsLean.JsString × TsLean.Unknown))))
    let result_some_40 ← result.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    return result_some_40
end TsLeanCorpus.Apps.FieldPathProject

namespace TsLeanCorpus.Apps.FieldPathProject
-- extern signatures for apps/field-path-project.ts (T-P2-07 regeneration)
-- extern x:es/Map#prototype.get
-- extern x:es/Map#prototype.set
-- extern x:es/ReadonlyMap#prototype.get
end TsLeanCorpus.Apps.FieldPathProject
