import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.VisibleFields
-- generated from apps/visible-fields.ts — do not edit
end TsLeanCorpus.Apps.VisibleFields

namespace TsLeanCorpus.Apps.VisibleFields
-- generated from apps/visible-fields.ts — do not edit
def unionFields {ε : Type} (a : (Option (List TsLean.JsString))) (b : (Option (List TsLean.JsString))) : TsLean.JsResult ε (Option (List TsLean.JsString)) :=
  do
    if ((a).isNone || (b).isNone) then
      return none
    let a_some_1 ← a.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    let b_some_2 ← b.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    return (some (TsLean.Array.sortDefaultStr (_root_.List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none) (TsLean.JsSet.values (TsLean.JsSet.ofValues (_root_.List.map TsLean.JsKey.str (a_some_1 ++ b_some_2)))))))
end TsLeanCorpus.Apps.VisibleFields

namespace TsLeanCorpus.Apps.VisibleFields
-- extern signatures for apps/visible-fields.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.VisibleFields
