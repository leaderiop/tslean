import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.IterativeJsonDepthGuard
-- generated from apps/iterative-json-depth-guard.ts — do not edit
/-- `EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined`: a union of string literals (bigint | boolean | function | number | object | string | symbol | undefined). -/
abbrev Enum_EnumBigintBooleanFunctionNumberObjectStringSymbolUndefined := TsLean.JsString
/-- `Record-2d9b305be449`: the canonical shape `Shape_empty_e3b0c442` (structural identity, T-P2-09-F4). -/
abbrev Record_Recordᵤ002D2d9b305be449 := TsLeanCorpus.Shapes.Shape_empty_e3b0c442
/-- `RecordDepthValue-76a3302db291`: the canonical shape `Shape_depth_value_7d17642a` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordDepthValueᵤ002D76a3302db291 := TsLeanCorpus.Shapes.Shape_depth_value_7d17642a
end TsLeanCorpus.Apps.IterativeJsonDepthGuard

namespace TsLeanCorpus.Apps.IterativeJsonDepthGuard.Codec
  -- codecs of apps/iterative-json-depth-guard.ts's records and unions (T-VAL-05) — do not edit
  /-- `Record-2d9b305be449` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Recordᵤ002D2d9b305be449 (_x : TsLeanCorpus.Apps.IterativeJsonDepthGuard.Record_Recordᵤ002D2d9b305be449) : TsLean.TslValue :=
    TsLean.TslValue.recV ([])
  /-- `{rec}` → `Record-2d9b305be449`: declared fields only, required fields present. -/
  def dec_Record_Recordᵤ002D2d9b305be449 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.IterativeJsonDepthGuard.Record_Recordᵤ002D2d9b305be449 := do
    let _fields ← TsLean.Oracle.recFields [] v
    pure ({  } : TsLeanCorpus.Apps.IterativeJsonDepthGuard.Record_Recordᵤ002D2d9b305be449)
  /-- `RecordDepthValue-76a3302db291` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordDepthValueᵤ002D76a3302db291 (x : TsLeanCorpus.Apps.IterativeJsonDepthGuard.Record_RecordDepthValueᵤ002D76a3302db291) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("value", TsLean.Oracle.encUnknown x.value)] ++ [("depth", TsLean.Oracle.encNum x.depth)])
  /-- `{rec}` → `RecordDepthValue-76a3302db291`: declared fields only, required fields present. -/
  def dec_Record_RecordDepthValueᵤ002D76a3302db291 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.IterativeJsonDepthGuard.Record_RecordDepthValueᵤ002D76a3302db291 := do
    let fields ← TsLean.Oracle.recFields ["value", "depth"] v
    let f0 ← TsLean.Oracle.reqField fields "value" TsLean.Oracle.decUnknown
    let f1 ← TsLean.Oracle.reqField fields "depth" TsLean.Oracle.decNum
    pure ({ value := f0, depth := f1 } : TsLeanCorpus.Apps.IterativeJsonDepthGuard.Record_RecordDepthValueᵤ002D76a3302db291)
end TsLeanCorpus.Apps.IterativeJsonDepthGuard.Codec

namespace TsLeanCorpus.Apps.IterativeJsonDepthGuard
-- generated from apps/iterative-json-depth-guard.ts — do not edit
def isPlainObject {ε : Type} (value : TsLean.Unknown) : TsLean.JsResult ε Bool :=
  do
    return ((((TsLean.Unknown.typeOf value) == (TsLean.JsString.ofUtf16 "object")) && (!(TsLean.Unknown.isNull value))) && (!(TsLean.Unknown.isArray value)))
def exceedsJsonDepth {ε : Type} (root : TsLean.Unknown) (maxDepth : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let mut stack := (TsLean.List.ofArray [({ value := root, depth := (TsLean.JsNum.int 0) } : TsLeanCorpus.Apps.IterativeJsonDepthGuard.Record_RecordDepthValueᵤ002D76a3302db291)])
    let (loop_1_ctl, loop_1_st) ← TsLean.Loop.run (ε := ε) (ρ := Bool) (fun (loop_1 : type_of% stack) => do
        let mut stack := loop_1
        let gt_2 ← TsLean.JsNum.gt (TsLean.Array.length stack) (TsLean.JsNum.int 0)
        if !gt_2 then
          return (TsLean.Loop.Step.done .normal stack)
        let frame := (_root_.List.getLast? stack)
        stack := (_root_.List.dropLast stack)
        if (frame).isNone then
          return (TsLean.Loop.Step.done .normal stack)
        let frame_some_3 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let gt_4 ← TsLean.JsNum.gt frame_some_3.depth maxDepth
        if gt_4 then
          return (TsLean.Loop.Step.done (.ret true) stack)
        let frame_some_5 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        if (TsLean.Unknown.isArray frame_some_5.value) then
          let frame_some_6 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let value_kind_7 ← (TsLean.Unknown.asArr frame_some_6.value).getDM (TsLean.failModel TsLean.ModelError.unsupported)
          for item in value_kind_7 do
            let frame_some_8 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
            let add_9 ← TsLean.JsNum.add frame_some_8.depth (TsLean.JsNum.int 1)
            stack := (TsLean.Array.concat stack (TsLean.List.ofArray [({ value := item, depth := add_9 } : TsLeanCorpus.Apps.IterativeJsonDepthGuard.Record_RecordDepthValueᵤ002D76a3302db291)]))
        else
          let frame_some_10 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let isPlainObject_11 ← TsLeanCorpus.Apps.IterativeJsonDepthGuard.isPlainObject frame_some_10.value
          if isPlainObject_11 then
            let frame_some_12 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
            let keys_13 ← TsLean.Unknown.keys frame_some_12.value
            for key in keys_13 do
              let frame_some_14 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
              let prop_15 ← TsLean.Unknown.getProp frame_some_14.value key
              let frame_some_16 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
              let add_17 ← TsLean.JsNum.add frame_some_16.depth (TsLean.JsNum.int 1)
              stack := (TsLean.Array.concat stack (TsLean.List.ofArray [({ value := prop_15, depth := add_17 } : TsLeanCorpus.Apps.IterativeJsonDepthGuard.Record_RecordDepthValueᵤ002D76a3302db291)]))
        pure (TsLean.Loop.Step.next stack)
      ) stack
    stack := loop_1_st
    match loop_1_ctl with
    | .ret ret_18 =>
        return ret_18
    | _ => pure ()
    return false
end TsLeanCorpus.Apps.IterativeJsonDepthGuard

namespace TsLeanCorpus.Apps.IterativeJsonDepthGuard
-- extern signatures for apps/iterative-json-depth-guard.ts (T-P2-07 regeneration)
-- extern x:es/Array#prototype.pop
-- extern x:es/Array#prototype.push
end TsLeanCorpus.Apps.IterativeJsonDepthGuard
