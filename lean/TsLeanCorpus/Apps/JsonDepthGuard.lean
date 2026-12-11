import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.JsonDepthGuard
-- generated from apps/json-depth-guard.ts — do not edit
/-- `EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined`: a union of string literals (bigint | boolean | function | number | object | string | symbol | undefined). -/
abbrev Enum_EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined := TsLean.JsString
/-- `Record-2d9b305be449`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_Recordᵤ002D2d9b305be449 := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
end TsLeanCorpus.Apps.JsonDepthGuard

namespace TsLeanCorpus.Apps.JsonDepthGuard.Codec
  -- codecs of apps/json-depth-guard.ts's records and unions (T-VAL-05) — do not edit
  /-- `Record-2d9b305be449` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Recordᵤ002D2d9b305be449 (_x : TsLeanCorpus.Apps.JsonDepthGuard.Record_Recordᵤ002D2d9b305be449) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `Record-2d9b305be449`: declared fields only, required fields present. -/
  def dec_Record_Recordᵤ002D2d9b305be449 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.JsonDepthGuard.Record_Recordᵤ002D2d9b305be449 := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.JsonDepthGuard.Record_Recordᵤ002D2d9b305be449)
end TsLeanCorpus.Apps.JsonDepthGuard.Codec

namespace TsLeanCorpus.Apps.JsonDepthGuard
-- generated from apps/json-depth-guard.ts — do not edit
def exceedsJsonDepthRec {ε : Type} (value : TsLean.Unknown) (maxDepth : TsLean.JsNum) (depth : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let gt_1 ← TsLean.JsNum.gt depth maxDepth
    if gt_1 then
      return true
    if (TsLean.Unknown.isArray value) then
      let value_kind_2 ← (TsLean.Unknown.asArr value).getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let someM_5 ← TsLean.Array.someM (fun (c : TsLean.Unknown) => do
          let add_3 ← TsLean.JsNum.add depth (TsLean.JsNum.int 1)
          let exceedsJsonDepthRec_4 ← TsLeanCorpus.Apps.JsonDepthGuard.exceedsJsonDepthRec c maxDepth add_3
          pure exceedsJsonDepthRec_4) value_kind_2
      return someM_5
    if ((((TsLean.Unknown.typeOf value) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull value))) && (!(TsLean.Unknown.isArray value))) then
      let values_6 ← TsLean.Unknown.values value
      let someM_9 ← TsLean.Array.someM (fun (v : TsLean.Unknown) => do
          let add_7 ← TsLean.JsNum.add depth (TsLean.JsNum.int 1)
          let exceedsJsonDepthRec_8 ← TsLeanCorpus.Apps.JsonDepthGuard.exceedsJsonDepthRec v maxDepth add_7
          pure exceedsJsonDepthRec_8) values_6
      return someM_9
    return false
partial_fixpoint
def exceedsJsonDepth {ε : Type} (root : TsLean.Unknown) (maxDepth : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let exceedsJsonDepthRec_10 ← TsLeanCorpus.Apps.JsonDepthGuard.exceedsJsonDepthRec root maxDepth (TsLean.JsNum.int 0)
    return exceedsJsonDepthRec_10
end TsLeanCorpus.Apps.JsonDepthGuard

namespace TsLeanCorpus.Apps.JsonDepthGuard
-- extern signatures for apps/json-depth-guard.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.JsonDepthGuard
