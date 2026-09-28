import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Apps.SecurityLabel

open TsLean

namespace TsLeanCorpus.Apps.LabelLattice
-- generated from apps/label-lattice.ts — do not edit
structure Record_RecordCompartmentsLevel where
  level : TsLean.JsNum
  compartments : (List TsLean.JsString)
  deriving Repr, BEq
/-- `EnumDominatedByDominatesEqualIncomparable`: a union of string literals (DominatedBy | Dominates | Equal | Incomparable). -/
abbrev Enum_EnumDominatedByDominatesEqualIncomparable := TsLean.JsString
structure Record_SecLabel where
  level : TsLean.JsNum
  compartments : (List TsLean.JsString)
  deriving Repr, BEq
end TsLeanCorpus.Apps.LabelLattice

namespace TsLeanCorpus.Apps.LabelLattice
-- generated from apps/label-lattice.ts — do not edit
def covers (outer : (List TsLean.JsString)) (inner : (List TsLean.JsString)) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    let es_ReadonlyArray_prototype_find_2 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_bc270ddc (fun (c : TsLean.JsString) => do
        let es_ReadonlyArray_prototype_find_1 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_bc270ddc (fun (o : TsLean.JsString) => do
            pure (o == c))
        pure ((es_ReadonlyArray_prototype_find_1).isNone))
    let missing := es_ReadonlyArray_prototype_find_2
    return (missing).isNone
def compareLabels (a : Record_RecordCompartmentsLevel) (b : Record_RecordCompartmentsLevel) : TsLean.JsResult TsLean.TslValue Enum_EnumDominatedByDominatesEqualIncomparable :=
  do
    let ge_3 ← TsLean.JsNum.ge a.level b.level
    let and_5 ← if ge_3 then do
        let covers_4 ← TsLeanCorpus.Apps.SecurityLabel.covers a.compartments b.compartments
        pure covers_4
      else do
        pure false
    let aOverB := and_5
    let ge_6 ← TsLean.JsNum.ge b.level a.level
    let and_8 ← if ge_6 then do
        let covers_7 ← TsLeanCorpus.Apps.SecurityLabel.covers b.compartments a.compartments
        pure covers_7
      else do
        pure false
    let bOverA := and_8
    if (aOverB && bOverA) then
      return (TsLean.JsString.ofUtf16 "Equal")
    if aOverB then
      return (TsLean.JsString.ofUtf16 "Dominates")
    if bOverA then
      return (TsLean.JsString.ofUtf16 "DominatedBy")
    return (TsLean.JsString.ofUtf16 "Incomparable")
def joinLabel (a : Record_RecordCompartmentsLevel) (b : Record_RecordCompartmentsLevel) : TsLean.JsResult TsLean.TslValue Record_RecordCompartmentsLevel :=
  do
    let ge_9 ← TsLean.JsNum.ge a.level b.level
    let level := (if ge_9 then a.level else b.level)
    let es_ReadonlyArray_prototype_filter_11 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_filter_efbd011d (fun (c : TsLean.JsString) => do
        let es_ReadonlyArray_prototype_find_10 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_bc270ddc (fun (o : TsLean.JsString) => do
            pure (o == c))
        pure ((es_ReadonlyArray_prototype_find_10).isNone))
    let extra := es_ReadonlyArray_prototype_filter_11
    return ({ compartments := (a.compartments ++ extra) } : Record_RecordCompartmentsLevel)
def labelDominates (a : Record_RecordCompartmentsLevel) (b : Record_RecordCompartmentsLevel) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    let compareLabels_12 ← TsLeanCorpus.Apps.SecurityLabel.compareLabels a b
    let or_14 ← if (compareLabels_12 == (TsLean.JsString.ofUtf16 "Equal")) then do
        pure true
      else do
        let compareLabels_13 ← TsLeanCorpus.Apps.SecurityLabel.compareLabels a b
        pure (compareLabels_13 == (TsLean.JsString.ofUtf16 "Dominates"))
    return or_14
def meetLabel {ε : Type} (a : Record_RecordCompartmentsLevel) (b : Record_RecordCompartmentsLevel) : TsLean.JsResult ε Record_RecordCompartmentsLevel :=
  do
    let ge_15 ← TsLean.JsNum.ge a.level b.level
    let level := (if ge_15 then b.level else a.level)
    let es_ReadonlyArray_prototype_filter_17 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_filter_efbd011d (fun (c : TsLean.JsString) => do
        let es_ReadonlyArray_prototype_find_16 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_bc270ddc (fun (o : TsLean.JsString) => do
            pure (o == c))
        pure (!(es_ReadonlyArray_prototype_find_16).isNone))
    return ({ compartments := es_ReadonlyArray_prototype_filter_17 } : Record_RecordCompartmentsLevel)
end TsLeanCorpus.Apps.LabelLattice

namespace TsLeanCorpus.Apps.LabelLattice
-- extern signatures for apps/label-lattice.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.filter
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.filter
-- extern x:es/ReadonlyArray#prototype.find
end TsLeanCorpus.Apps.LabelLattice
