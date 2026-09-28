import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.CombiningAlgorithms
-- generated from apps/combining-algorithms.ts — do not edit
/-- `EnumDenyPermit`: a union of string literals (Deny | Permit). -/
abbrev Enum_EnumDenyPermit := TsLean.JsString
structure Record_RecordAppliesEffect where
  applies : Bool
  effect : Enum_EnumDenyPermit
  deriving Repr, BEq
structure Record_Rule where
  applies : Bool
  effect : Enum_EnumDenyPermit
  deriving Repr, BEq
end TsLeanCorpus.Apps.CombiningAlgorithms

namespace TsLeanCorpus.Apps.CombiningAlgorithms
-- generated from apps/combining-algorithms.ts — do not edit
def soloDecision {ε : Type} (role : TsLean.JsString) : TsLean.JsResult ε Enum_EnumDenyPermit :=
  do
    if (role == (TsLean.JsString.ofUtf16 "admin")) then
      return (TsLean.JsString.ofUtf16 "Permit")
    return (TsLean.JsString.ofUtf16 "Deny")
def batchDecide (roles : (List TsLean.JsString)) : TsLean.JsResult TsLean.TslValue (List Enum_EnumDenyPermit) :=
  do
    let es_ReadonlyArray_prototype_map_2 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_map_27d183f0 roles (fun (role : TsLean.JsString) => do
        let soloDecision_1 ← soloDecision role
        pure soloDecision_1)
    return es_ReadonlyArray_prototype_map_2
def denyOverrides (rules : (List Record_RecordAppliesEffect)) : TsLean.JsResult TsLean.TslValue Enum_EnumDenyPermit :=
  do
    let es_ReadonlyArray_prototype_find_3 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_97d8dff4 rules (fun (r : Record_RecordAppliesEffect) => do
        pure (r.applies && (r.effect == (TsLean.JsString.ofUtf16 "Deny"))))
    let denied := es_ReadonlyArray_prototype_find_3
    if (!(denied).isNone) then
      return (TsLean.JsString.ofUtf16 "Deny")
    let es_ReadonlyArray_prototype_find_4 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_97d8dff4 rules (fun (r : Record_RecordAppliesEffect) => do
        pure r.applies)
    let permitted := es_ReadonlyArray_prototype_find_4
    if (!(permitted).isNone) then
      return (TsLean.JsString.ofUtf16 "Permit")
    return (TsLean.JsString.ofUtf16 "Deny")
def firstApplicable (rules : (List Record_RecordAppliesEffect)) : TsLean.JsResult TsLean.TslValue Enum_EnumDenyPermit :=
  do
    let es_ReadonlyArray_prototype_find_5 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_97d8dff4 rules (fun (r : Record_RecordAppliesEffect) => do
        pure r.applies)
    let hit := es_ReadonlyArray_prototype_find_5
    if (hit).isNone then
      return (TsLean.JsString.ofUtf16 "Deny")
    let hit_some_6 ← hit.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    return hit_some_6.effect
end TsLeanCorpus.Apps.CombiningAlgorithms

namespace TsLeanCorpus.Apps.CombiningAlgorithms
-- extern signatures for apps/combining-algorithms.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.map
end TsLeanCorpus.Apps.CombiningAlgorithms
