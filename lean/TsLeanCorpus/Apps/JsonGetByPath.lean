import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.JsonGetByPath
-- generated from apps/json-get-by-path.ts — do not edit
/-- `EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined`: a union of string literals (bigint | boolean | function | number | object | string | symbol | undefined). -/
abbrev Enum_EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined := TsLean.JsString
/-- `Record-2d9b305be449`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_Recordᵤ002D2d9b305be449 := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
end TsLeanCorpus.Apps.JsonGetByPath

namespace TsLeanCorpus.Apps.JsonGetByPath.Codec
  -- codecs of apps/json-get-by-path.ts's records and unions (T-VAL-05) — do not edit
  /-- `Record-2d9b305be449` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Recordᵤ002D2d9b305be449 (_x : TsLeanCorpus.Apps.JsonGetByPath.Record_Recordᵤ002D2d9b305be449) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `Record-2d9b305be449`: declared fields only, required fields present. -/
  def dec_Record_Recordᵤ002D2d9b305be449 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.JsonGetByPath.Record_Recordᵤ002D2d9b305be449 := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.JsonGetByPath.Record_Recordᵤ002D2d9b305be449)
end TsLeanCorpus.Apps.JsonGetByPath.Codec

namespace TsLeanCorpus.Apps.JsonGetByPath
-- generated from apps/json-get-by-path.ts — do not edit
def isPlainObject {ε : Type} (value : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return ((((TsLean.Unknown.typeOf value) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull value))) && (!(TsLean.Unknown.isArray value)))
def getByPathAt {ε : Type} (current : TsLean.Unknown) (parts : (List TsLean.JsString)) (i : TsLean.JsNum) : TsLean.JsResult ε TsLean.Unknown :=
  do
    TsLean.mayNotEnd
    let ge_1 ← TsLean.JsNum.ge i (TsLean.Array.length parts)
    if ge_1 then
      return current
    let isPlainObject_2 ← TsLeanCorpus.Apps.JsonGetByPath.isPlainObject current
    if isPlainObject_2 then
      if ((((TsLean.Unknown.typeOf current) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull current))) && (!(TsLean.Unknown.isArray current))) then
        let nonNull_3 ← (TsLean.Array.getIndex parts i).getDM (TsLean.failModel TsLean.ModelError.unsupported)
        -- assumeCast a:nonNull.1
        let part := nonNull_3
        let hasOwn_4 ← TsLean.Unknown.hasOwn current part
        if (!hasOwn_4) then
          return TsLean.Unknown.undef
        let prop_5 ← TsLean.Unknown.getProp current part
        let add_6 ← TsLean.JsNum.add i (TsLean.JsNum.int 1)
        let getByPathAt_7 ← TsLeanCorpus.Apps.JsonGetByPath.getByPathAt prop_5 parts add_6
        return getByPathAt_7
      return TsLean.Unknown.undef
    return TsLean.Unknown.undef
partial_fixpoint
def getByPath {ε : Type} (input : TsLean.Unknown) (path : TsLean.JsString) : TsLean.JsResult ε TsLean.Unknown :=
  do
    let cond_10 ← if (path == (TsLean.JsString.ofUtf16 "")) then do
        pure input
      else do
        let split_8 ← TsLean.JsString.split path (some (TsLean.JsString.ofUtf16 ".")) none
        let getByPathAt_9 ← TsLeanCorpus.Apps.JsonGetByPath.getByPathAt input split_8 (TsLean.JsNum.int 0)
        pure getByPathAt_9
    return cond_10
end TsLeanCorpus.Apps.JsonGetByPath

namespace TsLeanCorpus.Apps.JsonGetByPath
-- extern signatures for apps/json-get-by-path.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.JsonGetByPath
