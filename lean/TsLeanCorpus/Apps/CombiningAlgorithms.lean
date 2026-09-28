import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.CombiningAlgorithms
-- generated from apps/combining-algorithms.ts — do not edit
end TsLeanCorpus.Apps.CombiningAlgorithms

namespace TsLeanCorpus.Apps.CombiningAlgorithms
-- generated from apps/combining-algorithms.ts — do not edit
inductive Thrown_batchDecide where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def batchDecide (roles : TsLean.Value) : JsResult Thrown_batchDecide TsLean.Value :=
  do
    let ext_es_ReadonlyArray_prototype_map_2 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_map (fun role => do
  let soloDecision_1 ← soloDecision role
  soloDecision_1)
    return ext_es_ReadonlyArray_prototype_map_2
inductive Thrown_denyOverrides where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def denyOverrides (rules : TsLean.Value) : JsResult Thrown_denyOverrides EnumDenyPermit :=
  do
    let ext_es_ReadonlyArray_prototype_find_3 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun r => (r.applies && (r.effect == «TsLean.JsString.ofUtf16» "Deny")))
    let denied ← ext_es_ReadonlyArray_prototype_find_3
    if «!» (denied == «TsLean.es_undefined_value») then
      return «TsLean.JsString.ofUtf16» "Deny"
    let ext_es_ReadonlyArray_prototype_find_4 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun r => r.applies)
    let permitted ← ext_es_ReadonlyArray_prototype_find_4
    if «!» (permitted == «TsLean.es_undefined_value») then
      return «TsLean.JsString.ofUtf16» "Permit"
    return «TsLean.JsString.ofUtf16» "Deny"
inductive Thrown_firstApplicable where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def firstApplicable (rules : TsLean.Value) : JsResult Thrown_firstApplicable EnumDenyPermit :=
  do
    let ext_es_ReadonlyArray_prototype_find_5 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun r => r.applies)
    let hit ← ext_es_ReadonlyArray_prototype_find_5
    if (hit == «TsLean.es_undefined_value») then
      return «TsLean.JsString.ofUtf16» "Deny"
    return hit.effect
def soloDecision (role : TsLean.Value) : JsResult Empty EnumDenyPermit :=
  do
    if (role == «TsLean.JsString.ofUtf16» "admin") then
      return «TsLean.JsString.ofUtf16» "Permit"
    return «TsLean.JsString.ofUtf16» "Deny"
end TsLeanCorpus.Apps.CombiningAlgorithms

namespace TsLeanCorpus.Apps.CombiningAlgorithms
-- extern signatures for apps/combining-algorithms.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.map
end TsLeanCorpus.Apps.CombiningAlgorithms
