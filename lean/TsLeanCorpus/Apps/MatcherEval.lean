import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.MatcherEval
-- generated from apps/matcher-eval.ts — do not edit
structure Record_MExpr where
  tag : TsLean.JsString
  bound : TsLean.JsNum
  inner : (Option TsLeanCorpus.Apps.MatcherEval.Record_MExpr)
end TsLeanCorpus.Apps.MatcherEval

namespace TsLeanCorpus.Apps.MatcherEval
-- generated from apps/matcher-eval.ts — do not edit
def evaluateMExpr {ε : Type} (self : (Option TsLeanCorpus.Apps.MatcherEval.Record_MExpr)) (values : (List TsLean.JsNum)) : TsLean.JsResult ε Bool :=
  do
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
