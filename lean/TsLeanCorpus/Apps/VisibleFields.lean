import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.VisibleFields
-- generated from apps/visible-fields.ts — do not edit
end TsLeanCorpus.Apps.VisibleFields

namespace TsLeanCorpus.Apps.VisibleFields
-- generated from apps/visible-fields.ts — do not edit
inductive Thrown_unionFields where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def unionFields (a : TsLean.Value b : TsLean.Value) : JsResult Thrown_unionFields TsLean.Value :=
  do
    if ((a == «TsLean.es_undefined_value») || (b == «TsLean.es_undefined_value»)) then
      return «TsLean.es_undefined_value»
    let ext_es_Array_prototype_sort_1 ← TsLeanCorpus.External.ext_es_Array_prototype_sort 
    return ext_es_Array_prototype_sort_1
end TsLeanCorpus.Apps.VisibleFields

namespace TsLeanCorpus.Apps.VisibleFields
-- extern signatures for apps/visible-fields.ts (T-P2-07 regeneration)
-- extern x:es/Array#prototype.sort
end TsLeanCorpus.Apps.VisibleFields
