import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.GroupByHead
-- generated from apps/group-by-head.ts — do not edit
end TsLeanCorpus.Apps.GroupByHead

namespace TsLeanCorpus.Apps.GroupByHead
-- generated from apps/group-by-head.ts — do not edit
inductive Thrown_groupByHead where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def groupByHead (tails : TsLean.Value) : JsResult Thrown_groupByHead TsLean.Value :=
  do
    let es_Map_constructor_1 ← TsLean.es_Map_constructor
    let groups ← es_Map_constructor_1
    for tail in tails do
      let idx_2 ← TsLean.Array.atIndex tail «TsLean.Num.ofInt» "0"
      let head ← idx_2
      if (head == «TsLean.es_undefined_value») then
        continue
      let ext_es_ReadonlyArray_prototype_slice_3 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_slice «TsLean.Num.ofInt» "1"
      let rest ← ext_es_ReadonlyArray_prototype_slice_3
      let ext_es_Map_prototype_get_4 ← TsLeanCorpus.External.ext_es_Map_prototype_get head
      let existing ← ext_es_Map_prototype_get_4
      if (existing == «TsLean.es_undefined_value») then
        let ext_es_Map_prototype_set_5 ← TsLeanCorpus.External.ext_es_Map_prototype_set head «TsLean.List.ofArray» [rest]
        let _ ← ext_es_Map_prototype_set_5
      else
        let ext_es_Array_prototype_push_6 ← TsLeanCorpus.External.ext_es_Array_prototype_push rest
        let _ ← ext_es_Array_prototype_push_6
    return groups
end TsLeanCorpus.Apps.GroupByHead

namespace TsLeanCorpus.Apps.GroupByHead
-- extern signatures for apps/group-by-head.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.slice
-- extern x:es/Map#prototype.get
-- extern x:es/Map#prototype.set
-- extern x:es/Array#prototype.push
end TsLeanCorpus.Apps.GroupByHead
