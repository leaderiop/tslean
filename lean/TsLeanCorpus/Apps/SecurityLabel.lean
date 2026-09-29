import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SecurityLabel
-- generated from apps/security-label.ts — do not edit
/-- `RecordCompartmentsLevel`: the canonical shape `Shape_compartments_level_629e5a32` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordCompartmentsLevel := TsLeanCorpus.Shapes.Shape_compartments_level_629e5a32
/-- `EnumDominatedByDominatesEqualIncomparable`: a union of string literals (DominatedBy | Dominates | Equal | Incomparable). -/
abbrev Enum_EnumDominatedByDominatesEqualIncomparable := TsLean.JsString
/-- `EnumDominatedByDominatesIncomparable`: a union of string literals (DominatedBy | Dominates | Incomparable). -/
abbrev Enum_EnumDominatedByDominatesIncomparable := TsLean.JsString
/-- `SecurityLabel`: the canonical shape `Shape_compartments_level_629e5a32` (structural identity, T-P2-09-F4). -/
abbrev Record_SecurityLabel := TsLeanCorpus.Shapes.Shape_compartments_level_629e5a32
end TsLeanCorpus.Apps.SecurityLabel

namespace TsLeanCorpus.Apps.SecurityLabel
-- generated from apps/security-label.ts — do not edit
def covers (wider : (List TsLean.JsString)) (narrower : (List TsLean.JsString)) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    let eq_1 ← TsLean.JsNum.strictEq (TsLean.Array.length narrower) (TsLean.JsNum.int 0)
    if eq_1 then
      return true
    let «have» := (TsLean.JsSet.ofValues (List.map TsLean.JsKey.str wider))
    let es_ReadonlyArray_prototype_every_3 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_every_2e32d59c narrower (fun (c : TsLean.JsString) => do
        let es_Set_prototype_has_2 ← TsLeanCorpus.External.ext_es_Set_prototype_has_c5f85306 «have» c
        pure es_Set_prototype_has_2)
    return es_ReadonlyArray_prototype_every_3
def compareLabels (a : Record_RecordCompartmentsLevel) (b : Record_RecordCompartmentsLevel) : TsLean.JsResult TsLean.TslValue Enum_EnumDominatedByDominatesEqualIncomparable :=
  do
    let ge_4 ← TsLean.JsNum.ge a.level b.level
    let and_6 ← if ge_4 then do
        let covers_5 ← covers a.compartments b.compartments
        pure covers_5
      else do
        pure false
    let aOverB := and_6
    let ge_7 ← TsLean.JsNum.ge b.level a.level
    let and_9 ← if ge_7 then do
        let covers_8 ← covers b.compartments a.compartments
        pure covers_8
      else do
        pure false
    let bOverA := and_9
    if (aOverB && bOverA) then
      return (TsLean.JsString.ofUtf16 "Equal")
    if aOverB then
      return (TsLean.JsString.ofUtf16 "Dominates")
    if bOverA then
      return (TsLean.JsString.ofUtf16 "DominatedBy")
    return (TsLean.JsString.ofUtf16 "Incomparable")
def join {ε : Type} (a : Record_RecordCompartmentsLevel) (b : Record_RecordCompartmentsLevel) : TsLean.JsResult ε Record_RecordCompartmentsLevel :=
  do
    let max_10 ← TsLean.Math.max [a.level, b.level]
    return ({ level := max_10, compartments := (List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none) (TsLean.JsSet.values (TsLean.JsSet.ofValues (List.map TsLean.JsKey.str (a.compartments ++ b.compartments))))) } : Record_RecordCompartmentsLevel)
def labelDominates (a : Record_RecordCompartmentsLevel) (b : Record_RecordCompartmentsLevel) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    let compareLabels_11 ← compareLabels a b
    let ordering := compareLabels_11
    return ((ordering == (TsLean.JsString.ofUtf16 "Equal")) || (ordering == (TsLean.JsString.ofUtf16 "Dominates")))
def meet {ε : Type} (a : Record_RecordCompartmentsLevel) (b : Record_RecordCompartmentsLevel) : TsLean.JsResult ε Record_RecordCompartmentsLevel :=
  do
    let inB := (TsLean.JsSet.ofValues (List.map TsLean.JsKey.str b.compartments))
    let min_12 ← TsLean.Math.min [a.level, b.level]
    let es_ReadonlyArray_prototype_filter_14 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_filter_52a44e9a a.compartments (fun (c : TsLean.JsString) => do
        let es_Set_prototype_has_13 ← TsLeanCorpus.External.ext_es_Set_prototype_has_c5f85306 inB c
        pure es_Set_prototype_has_13)
    return ({ level := min_12, compartments := (List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none) (TsLean.JsSet.values (TsLean.JsSet.ofValues (List.map TsLean.JsKey.str es_ReadonlyArray_prototype_filter_14)))) } : Record_RecordCompartmentsLevel)
end TsLeanCorpus.Apps.SecurityLabel

namespace TsLeanCorpus.Apps.SecurityLabel
-- extern signatures for apps/security-label.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.every
-- extern x:es/Set#prototype.has
-- extern x:es/ReadonlyArray#prototype.filter
-- extern x:es/Set#prototype.has
end TsLeanCorpus.Apps.SecurityLabel
