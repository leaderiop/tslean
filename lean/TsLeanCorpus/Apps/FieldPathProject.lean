import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.FieldPathProject
-- generated from apps/field-path-project.ts — do not edit
end TsLeanCorpus.Apps.FieldPathProject

namespace TsLeanCorpus.Apps.FieldPathProject
-- generated from apps/field-path-project.ts — do not edit
inductive Thrown_grantsWhole where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def grantsWhole (tails : TsLean.Value) : JsResult Thrown_grantsWhole Bool :=
  do
    let ext_es_ReadonlyArray_prototype_some_1 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_some (fun tail => «TsLean.Num.eq» tail.length «TsLean.Num.ofInt» "0")
    let ext_es_ReadonlyArray_prototype_some_3 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_some (fun tail => do
  let idx_2 ← TsLean.Array.atIndex tail «TsLean.Num.ofInt» "0"
  ((«TsLean.Num.eq» tail.length «TsLean.Num.ofInt» "1" ↔ idx_2 | «TsLean.JsString.ofUtf16» "") == «TsLean.JsString.ofUtf16» "**"))
    return (ext_es_ReadonlyArray_prototype_some_1 || ext_es_ReadonlyArray_prototype_some_3)
inductive Thrown_groupByHead where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def groupByHead (tails : TsLean.Value) : JsResult Thrown_groupByHead TsLean.Value :=
  do
    let es_Map_constructor_4 ← TsLean.es_Map_constructor
    let groups ← es_Map_constructor_4
    for tail in tails do
      let idx_5 ← TsLean.Array.atIndex tail «TsLean.Num.ofInt» "0"
      let head ← idx_5
      if (head == «TsLean.es_undefined_value») then
        continue
      let ext_es_ReadonlyArray_prototype_slice_6 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_slice «TsLean.Num.ofInt» "1"
      let rest ← ext_es_ReadonlyArray_prototype_slice_6
      let ext_es_Map_prototype_get_7 ← TsLeanCorpus.External.ext_es_Map_prototype_get head
      let existing ← ext_es_Map_prototype_get_7
      if (existing == «TsLean.es_undefined_value») then
        let ext_es_Map_prototype_set_8 ← TsLeanCorpus.External.ext_es_Map_prototype_set head «TsLean.List.ofArray» [rest]
        let _ ← ext_es_Map_prototype_set_8
      else
        let ext_es_Array_prototype_push_9 ← TsLeanCorpus.External.ext_es_Array_prototype_push rest
        let _ ← ext_es_Array_prototype_push_9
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
