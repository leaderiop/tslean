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
    let mut groups := (TsLean.JsMap.empty : (TsLean.JsMap (List (List TsLean.JsString))))
    for tail in tails do
      let head := TsLean.Array.getIndex tail (TsLean.JsNum.int 0)
      if (head).isNone then
        continue
      let slice_1 ← TsLean.Array.slice tail (TsLean.JsNum.int 1) (TsLean.Array.length tail)
      let rest := slice_1
      let head_some_2 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let existing := (TsLean.JsMap.get groups (TsLean.JsKey.str head_some_2))
      if (existing).isNone then
        let head_some_3 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        groups := (TsLean.JsMap.set groups (TsLean.JsKey.str head_some_3) (TsLean.List.ofArray [rest]))
      else
        let head_some_4 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let existing_some_5 ← existing.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        groups := (TsLean.JsMap.set groups (TsLean.JsKey.str head_some_4) (existing_some_5 ++ (TsLean.List.ofArray [rest])))
    return groups
end TsLeanCorpus.Apps.GroupByHead

namespace TsLeanCorpus.Apps.GroupByHead
-- extern signatures for apps/group-by-head.ts (T-P2-07 regeneration)
-- extern x:es/Map#prototype.set
end TsLeanCorpus.Apps.GroupByHead
