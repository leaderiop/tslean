import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.EvaluatorKernels
-- generated from apps/evaluator-kernels.ts — do not edit
/-- `EnumActedNotActedUnknown`: a union of string literals (Acted | NotActed | Unknown). -/
abbrev Enum_EnumActedNotActedUnknown := TsLean.JsString
/-- `EnumDenyPermit`: a union of string literals (Deny | Permit). -/
abbrev Enum_EnumDenyPermit := TsLean.JsString
/-- `RecordCodeTag`: the canonical shape `Shape_code_tag_e261c9a4` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordCodeTag := TsLeanCorpus.Shapes.Shape_code_tag_e261c9a4
/-- `ErrorCode`: the canonical shape `Shape_code_tag_e261c9a4` (structural identity, T-P2-09-F4). -/
abbrev Record_ErrorCode := TsLeanCorpus.Shapes.Shape_code_tag_e261c9a4
end TsLeanCorpus.Apps.EvaluatorKernels

namespace TsLeanCorpus.Apps.EvaluatorKernels
-- generated from apps/evaluator-kernels.ts — do not edit
def historyUnknown : Enum_EnumActedNotActedUnknown := (TsLean.JsString.ofUtf16 "Unknown")
def ERROR_CODES : (List Record_RecordCodeTag) := (TsLean.List.ofArray [({ tag := (TsLean.JsString.ofUtf16 "AuthorizationDenied"), code := (TsLean.JsNum.int 1001) } : Record_RecordCodeTag), ({ tag := (TsLean.JsString.ofUtf16 "AttributeStoreOutage"), code := (TsLean.JsNum.int 1002) } : Record_RecordCodeTag), ({ tag := (TsLean.JsString.ofUtf16 "HistoryUnknown"), code := (TsLean.JsNum.int 1003) } : Record_RecordCodeTag), ({ tag := (TsLean.JsString.ofUtf16 "ObligationUndischarged"), code := (TsLean.JsNum.int 1004) } : Record_RecordCodeTag)])
def allOf (applies : (List Bool)) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    let es_ReadonlyArray_prototype_find_1 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_f8f2d354 applies (fun (a : Bool) => do
        pure (a == false))
    let first := es_ReadonlyArray_prototype_find_1
    if (first).isNone then
      return true
    return false
def anyOf (applies : (List Bool)) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    let es_ReadonlyArray_prototype_find_2 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_f8f2d354 applies (fun (a : Bool) => do
        pure (a == true))
    let first := es_ReadonlyArray_prototype_find_2
    if (first).isNone then
      return false
    return true
def hasActedPolicy {ε : Type} (answer : Enum_EnumActedNotActedUnknown) : TsLean.JsResult ε Enum_EnumDenyPermit :=
  do
    if (answer == (TsLean.JsString.ofUtf16 "Acted")) then
      return (TsLean.JsString.ofUtf16 "Permit")
    return (TsLean.JsString.ofUtf16 "Deny")
def hasNotActedPolicy {ε : Type} (answer : Enum_EnumActedNotActedUnknown) : TsLean.JsResult ε Enum_EnumDenyPermit :=
  do
    if (answer == (TsLean.JsString.ofUtf16 "NotActed")) then
      return (TsLean.JsString.ofUtf16 "Permit")
    return (TsLean.JsString.ofUtf16 "Deny")
def notHasActedNaive {ε : Type} (answer : Enum_EnumActedNotActedUnknown) : TsLean.JsResult ε Enum_EnumDenyPermit :=
  do
    let hasActedPolicy_3 ← hasActedPolicy answer
    let acted := hasActedPolicy_3
    if (acted == (TsLean.JsString.ofUtf16 "Permit")) then
      return (TsLean.JsString.ofUtf16 "Deny")
    return (TsLean.JsString.ofUtf16 "Permit")
end TsLeanCorpus.Apps.EvaluatorKernels

namespace TsLeanCorpus.Apps.EvaluatorKernels
-- extern signatures for apps/evaluator-kernels.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.find
end TsLeanCorpus.Apps.EvaluatorKernels
