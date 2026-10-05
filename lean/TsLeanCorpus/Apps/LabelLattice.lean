import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.LabelLattice
-- generated from apps/label-lattice.ts — do not edit
/-- `EnumDominatedByDominatesEqualIncomparable`: a union of string literals (DominatedBy | Dominates | Equal | Incomparable). -/
abbrev Enum_EnumDominatedByDominatesEqualIncomparable := TsLean.JsString
/-- `SecLabel`: the canonical shape `Shape_compartments_level_629e5a32` (structural identity, T-P2-09-F4). -/
abbrev Record_SecLabel := TsLeanCorpus.Shapes.Shape_compartments_level_629e5a32
end TsLeanCorpus.Apps.LabelLattice

namespace TsLeanCorpus.Apps.LabelLattice.Codec
  -- codecs of apps/label-lattice.ts's records and unions (T-VAL-05) — do not edit
  /-- `SecLabel` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_SecLabel (x : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("level", TsLean.Oracle.encNum x.level)] ++ [("compartments", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.compartments)])
  /-- `{rec}` → `SecLabel`: declared fields only, required fields present. -/
  def dec_Record_SecLabel (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.LabelLattice.Record_SecLabel := do
    let fields ← TsLean.Oracle.recFields ["level", "compartments"] v
    let f0 ← TsLean.Oracle.reqField fields "level" TsLean.Oracle.decNum
    let f1 ← TsLean.Oracle.reqField fields "compartments" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ level := f0, compartments := f1 } : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel)
end TsLeanCorpus.Apps.LabelLattice.Codec

namespace TsLeanCorpus.Apps.LabelLattice
-- generated from apps/label-lattice.ts — do not edit
def covers {ε : Type} (outer : (List TsLean.JsString)) (inner : (List TsLean.JsString)) : TsLean.JsResult ε Bool :=
  do
    let findM_2 ← TsLean.Array.findM (fun (c : TsLean.JsString) => do
        let findM_1 ← TsLean.Array.findM (fun (o : TsLean.JsString) => do
            pure (o == c)) outer
        pure ((findM_1).isNone)) inner
    let missing := findM_2
    return (missing).isNone
def compareLabels {ε : Type} (a : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel) (b : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel) : TsLean.JsResult ε TsLeanCorpus.Apps.LabelLattice.Enum_EnumDominatedByDominatesEqualIncomparable :=
  do
    let ge_3 ← TsLean.JsNum.ge a.level b.level
    let and_5 ← if ge_3 then do
        let covers_4 ← TsLeanCorpus.Apps.LabelLattice.covers a.compartments b.compartments
        pure covers_4
      else do
        pure false
    let aOverB := and_5
    let ge_6 ← TsLean.JsNum.ge b.level a.level
    let and_8 ← if ge_6 then do
        let covers_7 ← TsLeanCorpus.Apps.LabelLattice.covers b.compartments a.compartments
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
def joinLabel {ε : Type} (a : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel) (b : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel) : TsLean.JsResult ε TsLeanCorpus.Apps.LabelLattice.Record_SecLabel :=
  do
    let ge_9 ← TsLean.JsNum.ge a.level b.level
    let level := (if ge_9 then a.level else b.level)
    let filterM_11 ← TsLean.Array.filterM (fun (c : TsLean.JsString) => do
        let findM_10 ← TsLean.Array.findM (fun (o : TsLean.JsString) => do
            pure (o == c)) a.compartments
        pure ((findM_10).isNone)) b.compartments
    let extra := filterM_11
    return ({ level := level, compartments := (a.compartments ++ extra) } : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel)
def labelDominates {ε : Type} (a : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel) (b : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel) : TsLean.JsResult ε Bool :=
  do
    let compareLabels_12 ← TsLeanCorpus.Apps.LabelLattice.compareLabels a b
    let or_14 ← if (compareLabels_12 == (TsLean.JsString.ofUtf16 "Equal")) then do
        pure true
      else do
        let compareLabels_13 ← TsLeanCorpus.Apps.LabelLattice.compareLabels a b
        pure (compareLabels_13 == (TsLean.JsString.ofUtf16 "Dominates"))
    return or_14
def meetLabel {ε : Type} (a : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel) (b : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel) : TsLean.JsResult ε TsLeanCorpus.Apps.LabelLattice.Record_SecLabel :=
  do
    let ge_15 ← TsLean.JsNum.ge a.level b.level
    let level := (if ge_15 then b.level else a.level)
    let filterM_17 ← TsLean.Array.filterM (fun (c : TsLean.JsString) => do
        let findM_16 ← TsLean.Array.findM (fun (o : TsLean.JsString) => do
            pure (o == c)) b.compartments
        pure (!(findM_16).isNone)) a.compartments
    return ({ level := level, compartments := filterM_17 } : TsLeanCorpus.Apps.LabelLattice.Record_SecLabel)
end TsLeanCorpus.Apps.LabelLattice

namespace TsLeanCorpus.Apps.LabelLattice
-- extern signatures for apps/label-lattice.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.LabelLattice
