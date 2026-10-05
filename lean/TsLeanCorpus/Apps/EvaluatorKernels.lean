import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.EvaluatorKernels
-- generated from apps/evaluator-kernels.ts — do not edit
/-- `EnumDenyPermit`: a union of string literals (Deny | Permit). -/
abbrev Enum_EnumDenyPermit := TsLean.JsString
/-- `EnumActedNotActedUnknown`: a union of string literals (Acted | NotActed | Unknown). -/
abbrev Enum_EnumActedNotActedUnknown := TsLean.JsString
/-- `ErrorCode`: the canonical shape `Shape_code_tag_e261c9a4` (structural identity, T-P2-09-F4). -/
abbrev Record_ErrorCode := TsLeanCorpus.Shapes.Shape_code_tag_e261c9a4
end TsLeanCorpus.Apps.EvaluatorKernels

namespace TsLeanCorpus.Apps.EvaluatorKernels.Codec
  -- codecs of apps/evaluator-kernels.ts's records and unions (T-VAL-05) — do not edit
  /-- `ErrorCode` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_ErrorCode (x : TsLeanCorpus.Apps.EvaluatorKernels.Record_ErrorCode) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("tag", TsLean.Oracle.encStr x.tag)] ++ [("code", TsLean.Oracle.encNum x.code)])
  /-- `{rec}` → `ErrorCode`: declared fields only, required fields present. -/
  def dec_Record_ErrorCode (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.EvaluatorKernels.Record_ErrorCode := do
    let fields ← TsLean.Oracle.recFields ["tag", "code"] v
    let f0 ← TsLean.Oracle.reqField fields "tag" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "code" TsLean.Oracle.decNum
    pure ({ tag := f0, code := f1 } : TsLeanCorpus.Apps.EvaluatorKernels.Record_ErrorCode)
end TsLeanCorpus.Apps.EvaluatorKernels.Codec

namespace TsLeanCorpus.Apps.EvaluatorKernels
-- generated from apps/evaluator-kernels.ts — do not edit
def historyUnknown : TsLeanCorpus.Apps.EvaluatorKernels.Enum_EnumActedNotActedUnknown := (TsLean.JsString.ofUtf16 "Unknown")
def ERROR_CODES : (List TsLeanCorpus.Apps.EvaluatorKernels.Record_ErrorCode) := (TsLean.List.ofArray [({ tag := (TsLean.JsString.ofUtf16 "AuthorizationDenied"), code := (TsLean.JsNum.int 1001) } : TsLeanCorpus.Apps.EvaluatorKernels.Record_ErrorCode), ({ tag := (TsLean.JsString.ofUtf16 "AttributeStoreOutage"), code := (TsLean.JsNum.int 1002) } : TsLeanCorpus.Apps.EvaluatorKernels.Record_ErrorCode), ({ tag := (TsLean.JsString.ofUtf16 "HistoryUnknown"), code := (TsLean.JsNum.int 1003) } : TsLeanCorpus.Apps.EvaluatorKernels.Record_ErrorCode), ({ tag := (TsLean.JsString.ofUtf16 "ObligationUndischarged"), code := (TsLean.JsNum.int 1004) } : TsLeanCorpus.Apps.EvaluatorKernels.Record_ErrorCode)])
def allOf {ε : Type} (applies : (List Bool)) : TsLean.JsResult ε Bool :=
  do
    let findM_1 ← TsLean.Array.findM (fun (a : Bool) => do
        pure (a == false)) applies
    let first := findM_1
    if (first).isNone then
      return true
    return false
def anyOf {ε : Type} (applies : (List Bool)) : TsLean.JsResult ε Bool :=
  do
    let findM_2 ← TsLean.Array.findM (fun (a : Bool) => do
        pure (a == true)) applies
    let first := findM_2
    if (first).isNone then
      return false
    return true
def hasActedPolicy {ε : Type} (answer : TsLeanCorpus.Apps.EvaluatorKernels.Enum_EnumActedNotActedUnknown) : TsLean.JsResult ε TsLeanCorpus.Apps.EvaluatorKernels.Enum_EnumDenyPermit :=
  do
    if (answer == (TsLean.JsString.ofUtf16 "Acted")) then
      return (TsLean.JsString.ofUtf16 "Permit")
    return (TsLean.JsString.ofUtf16 "Deny")
def hasNotActedPolicy {ε : Type} (answer : TsLeanCorpus.Apps.EvaluatorKernels.Enum_EnumActedNotActedUnknown) : TsLean.JsResult ε TsLeanCorpus.Apps.EvaluatorKernels.Enum_EnumDenyPermit :=
  do
    if (answer == (TsLean.JsString.ofUtf16 "NotActed")) then
      return (TsLean.JsString.ofUtf16 "Permit")
    return (TsLean.JsString.ofUtf16 "Deny")
def notHasActedNaive {ε : Type} (answer : TsLeanCorpus.Apps.EvaluatorKernels.Enum_EnumActedNotActedUnknown) : TsLean.JsResult ε TsLeanCorpus.Apps.EvaluatorKernels.Enum_EnumDenyPermit :=
  do
    let hasActedPolicy_3 ← TsLeanCorpus.Apps.EvaluatorKernels.hasActedPolicy answer
    let acted := hasActedPolicy_3
    if (acted == (TsLean.JsString.ofUtf16 "Permit")) then
      return (TsLean.JsString.ofUtf16 "Deny")
    return (TsLean.JsString.ofUtf16 "Permit")
end TsLeanCorpus.Apps.EvaluatorKernels

namespace TsLeanCorpus.Apps.EvaluatorKernels
-- extern signatures for apps/evaluator-kernels.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.EvaluatorKernels
