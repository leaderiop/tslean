import TsLean
import TsLean.Value
import TsLeanCorpus.External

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
    let es_Array_prototype_sort_1 ← TsLeanCorpus.External.ext_es_Array_prototype_sort_5226064b
    return (some es_Array_prototype_sort_1)
end TsLeanCorpus.Apps.VisibleFields

namespace TsLeanCorpus.Apps.VisibleFields
-- extern signatures for apps/visible-fields.ts (T-P2-07 regeneration)
-- extern x:es/Array#prototype.sort
end TsLeanCorpus.Apps.VisibleFields
