import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.SecurityLabel
-- generated from apps/security-label.ts — do not edit
end TsLeanCorpus.Apps.SecurityLabel

namespace TsLeanCorpus.Apps.SecurityLabel
-- generated from apps/security-label.ts — do not edit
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
def covers (wider : TsLean.Value narrower : TsLean.Value) : JsResult Thrown_covers Bool :=
  do
    if «TsLean.Num.eq» narrower.length «TsLean.Num.ofInt» "0" then
      return true
    let es_Set_constructor_3 ← TsLean.es_Set_constructor wider
    let have ← es_Set_constructor_3
    let ext_es_ReadonlyArray_prototype_every_5 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_every (fun c => do
  let ext_es_Set_prototype_has_4 ← TsLeanCorpus.External.ext_es_Set_prototype_has c
  ext_es_Set_prototype_has_4)
    return ext_es_ReadonlyArray_prototype_every_5
inductive Thrown_labelDominates where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def labelDominates (a : TsLean.Value b : TsLean.Value) : JsResult Thrown_labelDominates Bool :=
  do
    let compareLabels_6 ← compareLabels a b
    let ordering ← compareLabels_6
    return ((ordering == «TsLean.JsString.ofUtf16» "Equal") || (ordering == «TsLean.JsString.ofUtf16» "Dominates"))
end TsLeanCorpus.Apps.SecurityLabel

namespace TsLeanCorpus.Apps.SecurityLabel
-- extern signatures for apps/security-label.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.every
-- extern x:es/Set#prototype.has
end TsLeanCorpus.Apps.SecurityLabel
