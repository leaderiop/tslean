import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.EvaluatorKernels
-- generated from apps/evaluator-kernels.ts — do not edit
end TsLeanCorpus.Apps.EvaluatorKernels

namespace TsLeanCorpus.Apps.EvaluatorKernels
-- generated from apps/evaluator-kernels.ts — do not edit
inductive Thrown_allOf where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def allOf (applies : TsLean.Value) : JsResult Thrown_allOf Bool :=
  do
    let ext_es_ReadonlyArray_prototype_find_1 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun a => (a == false))
    let first ← ext_es_ReadonlyArray_prototype_find_1
    if (first == «TsLean.es_undefined_value») then
      return true
    return false
inductive Thrown_anyOf where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def anyOf (applies : TsLean.Value) : JsResult Thrown_anyOf Bool :=
  do
    let ext_es_ReadonlyArray_prototype_find_2 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun a => (a == true))
    let first ← ext_es_ReadonlyArray_prototype_find_2
    if (first == «TsLean.es_undefined_value») then
      return false
    return true
def hasActedPolicy (answer : TsLean.Value) : JsResult Empty EnumDenyPermit :=
  do
    if (answer == «TsLean.JsString.ofUtf16» "Acted") then
      return «TsLean.JsString.ofUtf16» "Permit"
    return «TsLean.JsString.ofUtf16» "Deny"
def hasNotActedPolicy (answer : TsLean.Value) : JsResult Empty EnumDenyPermit :=
  do
    if (answer == «TsLean.JsString.ofUtf16» "NotActed") then
      return «TsLean.JsString.ofUtf16» "Permit"
    return «TsLean.JsString.ofUtf16» "Deny"
def notHasActedNaive (answer : TsLean.Value) : JsResult Empty EnumDenyPermit :=
  do
    let hasActedPolicy_3 ← hasActedPolicy answer
    let acted ← hasActedPolicy_3
    if (acted == «TsLean.JsString.ofUtf16» "Permit") then
      return «TsLean.JsString.ofUtf16» "Deny"
    return «TsLean.JsString.ofUtf16» "Permit"
end TsLeanCorpus.Apps.EvaluatorKernels

namespace TsLeanCorpus.Apps.EvaluatorKernels
-- extern signatures for apps/evaluator-kernels.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.find
end TsLeanCorpus.Apps.EvaluatorKernels
