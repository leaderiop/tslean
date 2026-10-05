import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.DecisionFold
-- generated from apps/decision-fold.ts — do not edit
structure Record_PNode where
  tag : TsLean.JsString
  key : TsLean.JsString
  bound : TsLean.JsNum
  left : (Option TsLeanCorpus.Apps.DecisionFold.Record_PNode)
  right : (Option TsLeanCorpus.Apps.DecisionFold.Record_PNode)
end TsLeanCorpus.Apps.DecisionFold

namespace TsLeanCorpus.Apps.DecisionFold.Codec
  -- codecs of apps/decision-fold.ts's records and unions (T-VAL-05) — do not edit
  mutual
    /-- `PNode` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PNode (x : TsLeanCorpus.Apps.DecisionFold.Record_PNode) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("tag", TsLean.Oracle.encStr x.tag)] ++ [("key", TsLean.Oracle.encStr x.key)] ++ [("bound", TsLean.Oracle.encNum x.bound)] ++ [("left", (TsLean.Oracle.encOption TsLeanCorpus.Apps.DecisionFold.Codec.enc_Record_PNode) x.left)] ++ [("right", (TsLean.Oracle.encOption TsLeanCorpus.Apps.DecisionFold.Codec.enc_Record_PNode) x.right)])
    /-- `{rec}` → `PNode`: declared fields only, required fields present. -/
    partial def dec_Record_PNode (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.DecisionFold.Record_PNode := do
      let fields ← TsLean.Oracle.recFields ["tag", "key", "bound", "left", "right"] v
      let f0 ← TsLean.Oracle.reqField fields "tag" TsLean.Oracle.decStr
      let f1 ← TsLean.Oracle.reqField fields "key" TsLean.Oracle.decStr
      let f2 ← TsLean.Oracle.reqField fields "bound" TsLean.Oracle.decNum
      let f3 ← TsLean.Oracle.reqField fields "left" (TsLean.Oracle.decOption TsLeanCorpus.Apps.DecisionFold.Codec.dec_Record_PNode)
      let f4 ← TsLean.Oracle.reqField fields "right" (TsLean.Oracle.decOption TsLeanCorpus.Apps.DecisionFold.Codec.dec_Record_PNode)
      pure ({ tag := f0, key := f1, bound := f2, left := f3, right := f4 } : TsLeanCorpus.Apps.DecisionFold.Record_PNode)
  end
end TsLeanCorpus.Apps.DecisionFold.Codec

namespace TsLeanCorpus.Apps.DecisionFold
-- generated from apps/decision-fold.ts — do not edit
def evalNode {ε : Type} (t : (Option TsLeanCorpus.Apps.DecisionFold.Record_PNode)) (permissions : (List TsLean.JsString)) (roles : (List TsLean.JsString)) (level : (Option TsLean.JsNum)) : TsLean.JsResult ε Bool :=
  do
    if (t).isNone then
      return false
    let t_some_1 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (t_some_1.tag == (TsLean.JsString.ofUtf16 "permission")) then
      let findM_3 ← TsLean.Array.findM (fun (p : TsLean.JsString) => do
          let t_some_2 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          pure (p == t_some_2.key)) permissions
      let hit := findM_3
      if (!(hit).isNone) then
        return true
      return false
    let t_some_4 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (t_some_4.tag == (TsLean.JsString.ofUtf16 "role")) then
      let findM_6 ← TsLean.Array.findM (fun (r : TsLean.JsString) => do
          let t_some_5 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          pure (r == t_some_5.key)) roles
      let hit := findM_6
      if (!(hit).isNone) then
        return true
      return false
    let t_some_7 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (t_some_7.tag == (TsLean.JsString.ofUtf16 "levelGte")) then
      if (level).isNone then
        return false
      let level_some_8 ← level.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let t_some_9 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let ge_10 ← TsLean.JsNum.ge level_some_8 t_some_9.bound
      return ge_10
    let t_some_11 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (t_some_11.tag == (TsLean.JsString.ofUtf16 "allOf")) then
      let t_some_12 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let evalNode_13 ← TsLeanCorpus.Apps.DecisionFold.evalNode t_some_12.left permissions roles level
      let and_16 ← if evalNode_13 then do
          let t_some_14 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let evalNode_15 ← TsLeanCorpus.Apps.DecisionFold.evalNode t_some_14.right permissions roles level
          pure evalNode_15
        else do
          pure false
      return and_16
    let t_some_17 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (t_some_17.tag == (TsLean.JsString.ofUtf16 "anyOf")) then
      let t_some_18 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let evalNode_19 ← TsLeanCorpus.Apps.DecisionFold.evalNode t_some_18.left permissions roles level
      let or_22 ← if evalNode_19 then do
          pure true
        else do
          let t_some_20 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let evalNode_21 ← TsLeanCorpus.Apps.DecisionFold.evalNode t_some_20.right permissions roles level
          pure evalNode_21
      return or_22
    return false
partial_fixpoint
end TsLeanCorpus.Apps.DecisionFold

namespace TsLeanCorpus.Apps.DecisionFold
-- extern signatures for apps/decision-fold.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.DecisionFold
