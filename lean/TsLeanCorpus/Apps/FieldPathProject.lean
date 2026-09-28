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
def grantsWhole (tails : (List (List TsLean.JsString))) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    let es_ReadonlyArray_prototype_some_2 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_some_21477a74 tails (fun (tail : (List TsLean.JsString)) => do
        let eq_1 ← TsLean.JsNum.strictEq (TsLean.Array.length tail) (TsLean.JsNum.int 0)
        pure eq_1)
    let or_8 ← if es_ReadonlyArray_prototype_some_2 then do
        pure true
      else do
        let es_ReadonlyArray_prototype_some_7 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_some_21477a74 tails (fun (tail : (List TsLean.JsString)) => do
            let eq_3 ← TsLean.JsNum.strictEq (TsLean.Array.length tail) (TsLean.JsNum.int 1)
            let cond_6 ← if eq_3 then do
                let idx_4 ← TsLean.Array.atIndex tail (TsLean.JsNum.int 0)
                let idx_some_5 ← idx_4.getDM (TsLean.failModel TsLean.ModelError.unsupported)
                pure idx_some_5
              else do
                pure (TsLean.JsString.ofUtf16 "")
            pure (cond_6 == (TsLean.JsString.ofUtf16 "**")))
        pure es_ReadonlyArray_prototype_some_7
    return or_8
def groupByHead (tails : (List (List TsLean.JsString))) : TsLean.JsResult TsLean.TslValue (TsLean.JsMap (List (List TsLean.JsString))) :=
  do
    let groups := TsLean.JsMap.empty
    for tail in tails do
      let idx_9 ← TsLean.Array.atIndex tail (TsLean.JsNum.int 0)
      let head := idx_9
      if (head).isNone then
        continue
      let es_ReadonlyArray_prototype_slice_10 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_slice_fe09fd66 tail (TsLean.JsNum.int 1)
      let rest := es_ReadonlyArray_prototype_slice_10
      let head_some_11 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
      let es_Map_prototype_get_12 ← TsLeanCorpus.External.ext_es_Map_prototype_get_f5d10786 groups head_some_11
      let existing := es_Map_prototype_get_12
      if (existing).isNone then
        let head_some_13 ← head.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let es_Map_prototype_set_14 ← TsLeanCorpus.External.ext_es_Map_prototype_set_4366b6c9 groups head_some_13 (TsLean.List.ofArray [rest])
      else
        let existing_some_15 ← existing.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let es_Array_prototype_push_16 ← TsLeanCorpus.External.ext_es_Array_prototype_push_2f5c53a3 existing_some_15 rest
    return groups
end TsLeanCorpus.Apps.FieldPathProject

namespace TsLeanCorpus.Apps.FieldPathProject
-- extern signatures for apps/field-path-project.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.slice
-- extern x:es/Map#prototype.get
-- extern x:es/Map#prototype.set
-- extern x:es/Array#prototype.push
-- extern x:es/ReadonlyArray#prototype.some
end TsLeanCorpus.Apps.FieldPathProject
