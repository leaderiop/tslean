import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.LabelLattice
-- generated from apps/label-lattice.ts — do not edit
end TsLeanCorpus.Apps.LabelLattice

namespace TsLeanCorpus.Apps.LabelLattice
-- generated from apps/label-lattice.ts — do not edit
inductive Thrown_compareLabels where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def compareLabels (a : TsLean.Value b : TsLean.Value) : JsResult Thrown_compareLabels EnumDominatedByDominatesEqualIncomparable :=
  do
    let covers_1 ← covers a.compartments b.compartments
    let aOverB := («TsLean.Num.ge» a.level b.level && covers_1)
    let covers_2 ← covers b.compartments a.compartments
    let bOverA := («TsLean.Num.ge» b.level a.level && covers_2)
    if (aOverB && bOverA) then
      return «TsLean.JsString.ofUtf16» "Equal"
    if aOverB then
      return «TsLean.JsString.ofUtf16» "Dominates"
    if bOverA then
      return «TsLean.JsString.ofUtf16» "DominatedBy"
    return «TsLean.JsString.ofUtf16» "Incomparable"
inductive Thrown_covers where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def covers (outer : TsLean.Value inner : TsLean.Value) : JsResult Thrown_covers Bool :=
  do
    let ext_es_ReadonlyArray_prototype_find_4 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun c => do
  let ext_es_ReadonlyArray_prototype_find_3 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun o => (o == c))
  (ext_es_ReadonlyArray_prototype_find_3 == «TsLean.es_undefined_value»))
    let missing ← ext_es_ReadonlyArray_prototype_find_4
    return (missing == «TsLean.es_undefined_value»)
inductive Thrown_joinLabel where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def joinLabel (a : TsLean.Value b : TsLean.Value) : JsResult Thrown_joinLabel RecordCompartmentsLevel :=
  do
    let level := («TsLean.Num.ge» a.level b.level ↔ a.level | b.level)
    let ext_es_ReadonlyArray_prototype_filter_6 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_filter (fun c => do
  let ext_es_ReadonlyArray_prototype_find_5 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun o => (o == c))
  (ext_es_ReadonlyArray_prototype_find_5 == «TsLean.es_undefined_value»))
    let extra ← ext_es_ReadonlyArray_prototype_filter_6
    return «TsLeanCorpus.RecordCompartmentsLevel.mk» «TsLean.List.ofArray» [a.compartments, extra]
inductive Thrown_labelDominates where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def labelDominates (a : TsLean.Value b : TsLean.Value) : JsResult Thrown_labelDominates Bool :=
  do
    let compareLabels_7 ← compareLabels a b
    let compareLabels_8 ← compareLabels a b
    return ((compareLabels_7 == «TsLean.JsString.ofUtf16» "Equal") || (compareLabels_8 == «TsLean.JsString.ofUtf16» "Dominates"))
def meetLabel (a : TsLean.Value b : TsLean.Value) : JsResult Empty RecordCompartmentsLevel :=
  do
    let level := («TsLean.Num.ge» a.level b.level ↔ b.level | a.level)
    let ext_es_ReadonlyArray_prototype_filter_10 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_filter (fun c => do
  let ext_es_ReadonlyArray_prototype_find_9 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun o => (o == c))
  «!» (ext_es_ReadonlyArray_prototype_find_9 == «TsLean.es_undefined_value»))
    return «TsLeanCorpus.RecordCompartmentsLevel.mk» ext_es_ReadonlyArray_prototype_filter_10
end TsLeanCorpus.Apps.LabelLattice

namespace TsLeanCorpus.Apps.LabelLattice
-- extern signatures for apps/label-lattice.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.filter
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.filter
-- extern x:es/ReadonlyArray#prototype.find
end TsLeanCorpus.Apps.LabelLattice
