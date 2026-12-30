import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PolicyTrees
-- generated from apps/policy-trees.ts — do not edit
/-- `PChain`: the canonical shape `Shape_bound_left_op_607fa165` (structural identity, T-P2-09-F4). -/
abbrev Record_PChain := TsLeanCorpus.Shapes.Shape_bound_left_op_607fa165
end TsLeanCorpus.Apps.PolicyTrees

namespace TsLeanCorpus.Apps.PolicyTrees.Codec
  -- codecs of apps/policy-trees.ts's records and unions (T-VAL-05) — do not edit
  mutual
    /-- `PChain` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_PChain (x : TsLeanCorpus.Apps.PolicyTrees.Record_PChain) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("op", TsLean.Oracle.encStr x.op)] ++ [("bound", TsLean.Oracle.encNum x.bound)] ++ [("left", (TsLean.Oracle.encOption TsLeanCorpus.Apps.PolicyTrees.Codec.enc_Record_PChain) x.left)])
    /-- `{rec}` → `PChain`: declared fields only, required fields present. -/
    partial def dec_Record_PChain (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PolicyTrees.Record_PChain := do
      let fields ← TsLean.Oracle.recFields ["op", "bound", "left"] v
      let f0 ← TsLean.Oracle.reqField fields "op" TsLean.Oracle.decStr
      let f1 ← TsLean.Oracle.reqField fields "bound" TsLean.Oracle.decNum
      let f2 ← TsLean.Oracle.reqField fields "left" (TsLean.Oracle.decOption TsLeanCorpus.Apps.PolicyTrees.Codec.dec_Record_PChain)
      pure ({ op := f0, bound := f1, left := f2 } : TsLeanCorpus.Apps.PolicyTrees.Record_PChain)
  end
end TsLeanCorpus.Apps.PolicyTrees.Codec

namespace TsLeanCorpus.Apps.PolicyTrees
-- generated from apps/policy-trees.ts — do not edit
def evalChain {ε : Type} (t : (Option TsLeanCorpus.Apps.PolicyTrees.Record_PChain)) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    TsLean.mayNotEnd
    if (t).isNone then
      return false
    let t_some_1 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    let and_4 ← if (t_some_1.op == (TsLean.JsString.ofUtf16 "Gte")) then do
        let t_some_2 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let le_3 ← TsLean.JsNum.le t_some_2.bound field
        pure le_3
      else do
        pure false
    if and_4 then
      return true
    let t_some_5 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    let and_8 ← if (t_some_5.op == (TsLean.JsString.ofUtf16 "Lt")) then do
        let t_some_6 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let lt_7 ← TsLean.JsNum.lt field t_some_6.bound
        pure lt_7
      else do
        pure false
    if and_8 then
      return true
    let t_some_9 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    let and_12 ← if (t_some_9.op == (TsLean.JsString.ofUtf16 "Eq")) then do
        let t_some_10 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let eq_11 ← TsLean.JsNum.strictEq field t_some_10.bound
        pure eq_11
      else do
        pure false
    if and_12 then
      return true
    let t_some_13 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    let and_16 ← if (t_some_13.op == (TsLean.JsString.ofUtf16 "Neq")) then do
        let t_some_14 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let ne_15 ← TsLean.JsNum.strictEq field t_some_14.bound
        pure (!ne_15)
      else do
        pure false
    if and_16 then
      return true
    let t_some_17 ← t.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    let evalChain_18 ← TsLeanCorpus.Apps.PolicyTrees.evalChain t_some_17.left field
    return evalChain_18
partial_fixpoint
end TsLeanCorpus.Apps.PolicyTrees

namespace TsLeanCorpus.Apps.PolicyTrees
-- extern signatures for apps/policy-trees.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PolicyTrees
