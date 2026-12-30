import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.MatcherEval
-- generated from apps/matcher-eval.ts — do not edit
/-- `MExpr`: the canonical shape `Shape_bound_inner_tag_db4b7e01` (structural identity, T-P2-09-F4). -/
abbrev Record_MExpr := TsLeanCorpus.Shapes.Shape_bound_inner_tag_db4b7e01
end TsLeanCorpus.Apps.MatcherEval

namespace TsLeanCorpus.Apps.MatcherEval.Codec
  -- codecs of apps/matcher-eval.ts's records and unions (T-VAL-05) — do not edit
  mutual
    /-- `MExpr` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
    partial def enc_Record_MExpr (x : TsLeanCorpus.Apps.MatcherEval.Record_MExpr) : TsLean.TslValue :=
      TsLean.TslValue.recV ([("tag", TsLean.Oracle.encStr x.tag)] ++ [("bound", TsLean.Oracle.encNum x.bound)] ++ [("inner", (TsLean.Oracle.encOption TsLeanCorpus.Apps.MatcherEval.Codec.enc_Record_MExpr) x.inner)])
    /-- `{rec}` → `MExpr`: declared fields only, required fields present. -/
    partial def dec_Record_MExpr (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.MatcherEval.Record_MExpr := do
      let fields ← TsLean.Oracle.recFields ["tag", "bound", "inner"] v
      let f0 ← TsLean.Oracle.reqField fields "tag" TsLean.Oracle.decStr
      let f1 ← TsLean.Oracle.reqField fields "bound" TsLean.Oracle.decNum
      let f2 ← TsLean.Oracle.reqField fields "inner" (TsLean.Oracle.decOption TsLeanCorpus.Apps.MatcherEval.Codec.dec_Record_MExpr)
      pure ({ tag := f0, bound := f1, inner := f2 } : TsLeanCorpus.Apps.MatcherEval.Record_MExpr)
  end
end TsLeanCorpus.Apps.MatcherEval.Codec

namespace TsLeanCorpus.Apps.MatcherEval
-- generated from apps/matcher-eval.ts — do not edit
def evaluateMExpr {ε : Type} (self : (Option TsLeanCorpus.Apps.MatcherEval.Record_MExpr)) (values : (List TsLean.JsNum)) : TsLean.JsResult ε Bool :=
  do
    TsLean.mayNotEnd
    if (self).isNone then
      return false
    let self_some_1 ← self.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (self_some_1.tag == (TsLean.JsString.ofUtf16 "gte")) then
      let everyM_4 ← TsLean.Array.everyM (fun (v : TsLean.JsNum) => do
          let self_some_2 ← self.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let ge_3 ← TsLean.JsNum.ge v self_some_2.bound
          pure ge_3) values
      return everyM_4
    let self_some_5 ← self.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (self_some_5.tag == (TsLean.JsString.ofUtf16 "some")) then
      let someM_8 ← TsLean.Array.someM (fun (v : TsLean.JsNum) => do
          let self_some_6 ← self.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let evaluateMExpr_7 ← TsLeanCorpus.Apps.MatcherEval.evaluateMExpr self_some_6.inner (TsLean.List.ofArray [v])
          pure evaluateMExpr_7) values
      return someM_8
    let self_some_9 ← self.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (self_some_9.tag == (TsLean.JsString.ofUtf16 "every")) then
      let everyM_12 ← TsLean.Array.everyM (fun (v : TsLean.JsNum) => do
          let self_some_10 ← self.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let evaluateMExpr_11 ← TsLeanCorpus.Apps.MatcherEval.evaluateMExpr self_some_10.inner (TsLean.List.ofArray [v])
          pure evaluateMExpr_11) values
      return everyM_12
    return false
partial_fixpoint
end TsLeanCorpus.Apps.MatcherEval

namespace TsLeanCorpus.Apps.MatcherEval
-- extern signatures for apps/matcher-eval.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.MatcherEval
