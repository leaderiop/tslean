import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.SecurityLabel
-- generated from apps/security-label.ts — do not edit
/-- `EnumDominatedByDominatesEqualIncomparable`: a union of string literals (DominatedBy | Dominates | Equal | Incomparable). -/
abbrev Enum_EnumDominatedByDominatesEqualIncomparable := TsLean.JsString
/-- `SecurityLabel`: the canonical shape `Shape_compartments_level_629e5a32` (structural identity, T-P2-09-F4). -/
abbrev Record_SecurityLabel := TsLeanCorpus.Shapes.Shape_compartments_level_629e5a32
/-- `EnumDominatedByDominatesIncomparable`: a union of string literals (DominatedBy | Dominates | Incomparable). -/
abbrev Enum_EnumDominatedByDominatesIncomparable := TsLean.JsString
end TsLeanCorpus.Apps.SecurityLabel

namespace TsLeanCorpus.Apps.SecurityLabel.Codec
  -- codecs of apps/security-label.ts's records and unions (T-VAL-05) — do not edit
  /-- `SecurityLabel` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_SecurityLabel (x : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("level", TsLean.Oracle.encNum x.level)] ++ [("compartments", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.compartments)])
  /-- `{rec}` → `SecurityLabel`: declared fields only, required fields present. -/
  def dec_Record_SecurityLabel (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel := do
    let fields ← TsLean.Oracle.recFields ["level", "compartments"] v
    let f0 ← TsLean.Oracle.reqField fields "level" TsLean.Oracle.decNum
    let f1 ← TsLean.Oracle.reqField fields "compartments" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    pure ({ level := f0, compartments := f1 } : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel)
end TsLeanCorpus.Apps.SecurityLabel.Codec

namespace TsLeanCorpus.Apps.SecurityLabel
-- generated from apps/security-label.ts — do not edit
def covers {ε : Type} (wider : (List TsLean.JsString)) (narrower : (List TsLean.JsString)) : TsLean.JsResult ε Bool :=
  do
    let eq_1 ← TsLean.JsNum.strictEq (TsLean.Array.length narrower) (TsLean.JsNum.int 0)
    if eq_1 then
      return true
    let «have» := (TsLean.JsSet.ofValues (_root_.List.map TsLean.JsKey.str wider))
    let everyM_2 ← TsLean.Array.everyM (fun (c : TsLean.JsString) => do
        pure (TsLean.JsSet.has «have» (TsLean.JsKey.str c))) narrower
    return everyM_2
def compareLabels {ε : Type} (a : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel) (b : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel) : TsLean.JsResult ε TsLeanCorpus.Apps.SecurityLabel.Enum_EnumDominatedByDominatesEqualIncomparable :=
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
def join {ε : Type} (a : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel) (b : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel) : TsLean.JsResult ε TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel :=
  do
    let max_9 ← TsLean.Math.max [a.level, b.level]
    return ({ level := max_9, compartments := (_root_.List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none) (TsLean.JsSet.values (TsLean.JsSet.ofValues (_root_.List.map TsLean.JsKey.str (a.compartments ++ b.compartments))))) } : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel)
def labelDominates {ε : Type} (a : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel) (b : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel) : TsLean.JsResult ε Bool :=
  do
    let compareLabels_10 ← TsLeanCorpus.Apps.SecurityLabel.compareLabels a b
    let ordering := compareLabels_10
    return ((ordering == (TsLean.JsString.ofUtf16 "Equal")) || (ordering == (TsLean.JsString.ofUtf16 "Dominates")))
def meet {ε : Type} (a : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel) (b : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel) : TsLean.JsResult ε TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel :=
  do
    let inB := (TsLean.JsSet.ofValues (_root_.List.map TsLean.JsKey.str b.compartments))
    let min_11 ← TsLean.Math.min [a.level, b.level]
    let filterM_12 ← TsLean.Array.filterM (fun (c : TsLean.JsString) => do
        pure (TsLean.JsSet.has inB (TsLean.JsKey.str c))) a.compartments
    return ({ level := min_11, compartments := (_root_.List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none) (TsLean.JsSet.values (TsLean.JsSet.ofValues (_root_.List.map TsLean.JsKey.str filterM_12)))) } : TsLeanCorpus.Apps.SecurityLabel.Record_SecurityLabel)
end TsLeanCorpus.Apps.SecurityLabel

namespace TsLeanCorpus.Apps.SecurityLabel
-- extern signatures for apps/security-label.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.SecurityLabel
