import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.FieldPathProject
-- generated from apps/field-path-project.ts — do not edit
end TsLeanCorpus.Apps.FieldPathProject

namespace TsLeanCorpus.Apps.FieldPathProject
-- generated from apps/field-path-project.ts — do not edit
def grantsWhole {ε : Type} (tails : (List (List TsLean.JsString))) : TsLean.JsResult ε Bool :=
  do
    let someM_2 ← TsLean.Array.someM (fun (tail : (List TsLean.JsString)) => do
        let eq_1 ← TsLean.JsNum.strictEq (TsLean.Array.length tail) (TsLean.JsNum.int 0)
        pure eq_1) tails
    let or_7 ← if someM_2 then do
        pure true
      else do
        let someM_6 ← TsLean.Array.someM (fun (tail : (List TsLean.JsString)) => do
            let eq_3 ← TsLean.JsNum.strictEq (TsLean.Array.length tail) (TsLean.JsNum.int 1)
            let cond_5 ← if eq_3 then do
                let idx_some_4 ← (TsLean.Array.getIndex tail (TsLean.JsNum.int 0)).getDM (TsLean.failModel TsLean.ModelError.unsupported)
                pure idx_some_4
              else do
                pure (TsLean.JsString.ofUtf16 "")
            pure (cond_5 == (TsLean.JsString.ofUtf16 "**"))) tails
        pure someM_6
    return or_7
end TsLeanCorpus.Apps.FieldPathProject

namespace TsLeanCorpus.Apps.FieldPathProject
-- extern signatures for apps/field-path-project.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.FieldPathProject
