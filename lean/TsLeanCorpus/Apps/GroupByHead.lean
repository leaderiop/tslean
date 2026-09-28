import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.GroupByHead
-- generated from apps/group-by-head.ts — do not edit
end TsLeanCorpus.Apps.GroupByHead

namespace TsLeanCorpus.Apps.GroupByHead
-- generated from apps/group-by-head.ts — do not edit
def groupByHead (tails : (List (List TsLean.JsString))) : TsLean.JsResult TsLean.TslValue (TsLean.JsMap (List (List TsLean.JsString))) :=
  do
    let groups := TsLean.JsMap.empty
    for tail in tails do
      let idx_1 ← TsLean.Array.atIndex tail (TsLean.JsNum.int 0)
      let head := idx_1
      if (head).isNone then
        continue
      let es_ReadonlyArray_prototype_slice_2 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_slice_fe09fd66 tail (TsLean.JsNum.int 1)
      let rest := es_ReadonlyArray_prototype_slice_2
      let head_some_3 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let es_Map_prototype_get_4 ← TsLeanCorpus.External.ext_es_Map_prototype_get_f5d10786 groups head_some_3
      let existing := es_Map_prototype_get_4
      if (existing).isNone then
        let head_some_5 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let es_Map_prototype_set_6 ← TsLeanCorpus.External.ext_es_Map_prototype_set_4366b6c9 groups head_some_5 (TsLean.List.ofArray [rest])
      else
        let existing_some_7 ← existing.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let es_Array_prototype_push_8 ← TsLeanCorpus.External.ext_es_Array_prototype_push_2f5c53a3 existing_some_7 rest
    return groups
end TsLeanCorpus.Apps.GroupByHead

namespace TsLeanCorpus.Apps.GroupByHead
-- extern signatures for apps/group-by-head.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.slice
-- extern x:es/Map#prototype.get
-- extern x:es/Map#prototype.set
-- extern x:es/Array#prototype.push
end TsLeanCorpus.Apps.GroupByHead
