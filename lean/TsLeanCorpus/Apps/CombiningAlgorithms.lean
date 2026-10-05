import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.CombiningAlgorithms
-- generated from apps/combining-algorithms.ts — do not edit
/-- `EnumDenyPermit`: a union of string literals (Deny | Permit). -/
abbrev Enum_EnumDenyPermit := TsLean.JsString
/-- `Rule`: the canonical shape `Shape_applies_effect_1e7f5995` (structural identity, T-P2-09-F4). -/
abbrev Record_Rule := TsLeanCorpus.Shapes.Shape_applies_effect_1e7f5995
end TsLeanCorpus.Apps.CombiningAlgorithms

namespace TsLeanCorpus.Apps.CombiningAlgorithms.Codec
  -- codecs of apps/combining-algorithms.ts's records and unions (T-VAL-05) — do not edit
  /-- `Rule` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Rule (x : TsLeanCorpus.Apps.CombiningAlgorithms.Record_Rule) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("applies", TsLean.Oracle.encBool x.applies)] ++ [("effect", TsLean.Oracle.encStr x.effect)])
  /-- `{rec}` → `Rule`: declared fields only, required fields present. -/
  def dec_Record_Rule (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.CombiningAlgorithms.Record_Rule := do
    let fields ← TsLean.Oracle.recFields ["applies", "effect"] v
    let f0 ← TsLean.Oracle.reqField fields "applies" TsLean.Oracle.decBool
    let f1 ← TsLean.Oracle.reqField fields "effect" (TsLean.Oracle.decEnum ["Deny", "Permit"])
    pure ({ applies := f0, effect := f1 } : TsLeanCorpus.Apps.CombiningAlgorithms.Record_Rule)
end TsLeanCorpus.Apps.CombiningAlgorithms.Codec

namespace TsLeanCorpus.Apps.CombiningAlgorithms
-- generated from apps/combining-algorithms.ts — do not edit
def soloDecision {ε : Type} (role : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.CombiningAlgorithms.Enum_EnumDenyPermit :=
  do
    if (role == (TsLean.JsString.ofUtf16 "admin")) then
      return (TsLean.JsString.ofUtf16 "Permit")
    return (TsLean.JsString.ofUtf16 "Deny")
def batchDecide {ε : Type} (roles : (List TsLean.JsString)) : TsLean.JsResult ε (List TsLeanCorpus.Apps.CombiningAlgorithms.Enum_EnumDenyPermit) :=
  do
    let mapM_2 ← TsLean.Array.mapM (fun (role : TsLean.JsString) => do
        let soloDecision_1 ← TsLeanCorpus.Apps.CombiningAlgorithms.soloDecision role
        pure soloDecision_1) roles
    return mapM_2
def denyOverrides {ε : Type} (rules : (List TsLeanCorpus.Apps.CombiningAlgorithms.Record_Rule)) : TsLean.JsResult ε TsLeanCorpus.Apps.CombiningAlgorithms.Enum_EnumDenyPermit :=
  do
    let findM_3 ← TsLean.Array.findM (fun (r : TsLeanCorpus.Apps.CombiningAlgorithms.Record_Rule) => do
        pure (r.applies && (r.effect == (TsLean.JsString.ofUtf16 "Deny")))) rules
    let denied := findM_3
    if (!(denied).isNone) then
      return (TsLean.JsString.ofUtf16 "Deny")
    let findM_4 ← TsLean.Array.findM (fun (r : TsLeanCorpus.Apps.CombiningAlgorithms.Record_Rule) => do
        pure r.applies) rules
    let permitted := findM_4
    if (!(permitted).isNone) then
      return (TsLean.JsString.ofUtf16 "Permit")
    return (TsLean.JsString.ofUtf16 "Deny")
def firstApplicable {ε : Type} (rules : (List TsLeanCorpus.Apps.CombiningAlgorithms.Record_Rule)) : TsLean.JsResult ε TsLeanCorpus.Apps.CombiningAlgorithms.Enum_EnumDenyPermit :=
  do
    let findM_5 ← TsLean.Array.findM (fun (r : TsLeanCorpus.Apps.CombiningAlgorithms.Record_Rule) => do
        pure r.applies) rules
    let hit := findM_5
    if (hit).isNone then
      return (TsLean.JsString.ofUtf16 "Deny")
    let hit_some_6 ← hit.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    return hit_some_6.effect
end TsLeanCorpus.Apps.CombiningAlgorithms

namespace TsLeanCorpus.Apps.CombiningAlgorithms
-- extern signatures for apps/combining-algorithms.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.CombiningAlgorithms
