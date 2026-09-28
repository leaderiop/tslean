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
def unionFields (a : (Option (List TsLean.JsString))) (b : (Option (List TsLean.JsString))) : TsLean.JsResult TsLean.TslValue (Option (List TsLean.JsString)) :=
  do
    if ((a).isNone || (b).isNone) then
      return none
    let a_some_1 ← a.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    let b_some_2 ← b.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    let es_Array_prototype_sort_3 ← TsLeanCorpus.External.ext_es_Array_prototype_sort_c2bfd8c6 (List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none) (TsLean.JsSet.values (TsLean.JsSet.ofValues (List.map TsLean.JsKey.str (a_some_1 ++ b_some_2)))))
    return (some es_Array_prototype_sort_3)
end TsLeanCorpus.Apps.VisibleFields

namespace TsLeanCorpus.Apps.VisibleFields
-- extern signatures for apps/visible-fields.ts (T-P2-07 regeneration)
-- extern x:es/Array#prototype.sort
end TsLeanCorpus.Apps.VisibleFields
