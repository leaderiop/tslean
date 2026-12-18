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
-- TSL-E512: function projectRec: parameter at body[1].then[2].init.receiver.args[0].body[6].then[0].init.args[0]: an opaque type → Map<str, an opaque type> has no conversion
-- TSL-E507: function project: uses projectRec, which the translator refused (TSL-E512)
end TsLeanCorpus.Apps.FieldPathProject

namespace TsLeanCorpus.Apps.FieldPathProject
-- extern signatures for apps/field-path-project.ts (T-P2-07 regeneration)
-- extern x:es/Map#prototype.get
-- extern x:es/Map#prototype.set
-- extern x:es/ReadonlyMap#prototype.get
end TsLeanCorpus.Apps.FieldPathProject
