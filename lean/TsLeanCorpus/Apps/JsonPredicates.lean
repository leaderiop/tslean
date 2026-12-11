import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.JsonPredicates
-- generated from apps/json-predicates.ts — do not edit
/-- `EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined`: a union of string literals (bigint | boolean | function | number | object | string | symbol | undefined). -/
abbrev Enum_EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined := TsLean.JsString
/-- `Record-2d9b305be449`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_Recordᵤ002D2d9b305be449 := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
end TsLeanCorpus.Apps.JsonPredicates

namespace TsLeanCorpus.Apps.JsonPredicates.Codec
  -- codecs of apps/json-predicates.ts's records and unions (T-VAL-05) — do not edit
  /-- `Record-2d9b305be449` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Recordᵤ002D2d9b305be449 (_x : TsLeanCorpus.Apps.JsonPredicates.Record_Recordᵤ002D2d9b305be449) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `Record-2d9b305be449`: declared fields only, required fields present. -/
  def dec_Record_Recordᵤ002D2d9b305be449 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.JsonPredicates.Record_Recordᵤ002D2d9b305be449 := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.JsonPredicates.Record_Recordᵤ002D2d9b305be449)
end TsLeanCorpus.Apps.JsonPredicates.Codec

namespace TsLeanCorpus.Apps.JsonPredicates
-- generated from apps/json-predicates.ts — do not edit
def containsValue (value : TsLean.Unknown) (needle : TsLean.Unknown) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    if (TsLean.Unknown.isArray value) then
      let value_kind_1 ← (TsLean.Unknown.asArr value).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let includes_2 ← TsLean.Unknown.includes value_kind_1 needle
      return includes_2
    if (((TsLean.Unknown.typeOf value) == (TsLean.JsString.ofUtf16 "string")) && ((TsLean.Unknown.typeOf needle) == (TsLean.JsString.ofUtf16 "string"))) then
      let value_kind_3 ← (TsLean.Unknown.asStr value).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let needle_kind_4 ← (TsLean.Unknown.asStr needle).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let es_String_prototype_includes_5 ← TsLeanCorpus.External.ext_es_String_prototype_includes_db58fa42 value_kind_3 needle_kind_4
      return es_String_prototype_includes_5
    return false
def isObject {ε : Type} (v : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return (((TsLean.Unknown.typeOf v) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull v)))
def isPlainObject {ε : Type} (value : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return ((((TsLean.Unknown.typeOf value) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull value))) && (!(TsLean.Unknown.isArray value)))
def lengthOf {ε : Type} (value : TsLean.Unknown) : TsLean.JsResult ε (Option TsLean.JsNum) :=
  do
    if (TsLean.Unknown.isArray value) then
      let value_kind_6 ← (TsLean.Unknown.asArr value).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (some (TsLean.Array.length value_kind_6))
    if ((TsLean.Unknown.typeOf value) == (TsLean.JsString.ofUtf16 "string")) then
      let value_kind_7 ← (TsLean.Unknown.asStr value).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      return (some (TsLean.JsString.length value_kind_7))
    return none
end TsLeanCorpus.Apps.JsonPredicates

namespace TsLeanCorpus.Apps.JsonPredicates
-- extern signatures for apps/json-predicates.ts (T-P2-07 regeneration)
-- extern x:es/String#prototype.includes
end TsLeanCorpus.Apps.JsonPredicates
