import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.FieldPathShape
-- generated from apps/field-path-shape.ts — do not edit
end TsLeanCorpus.Apps.FieldPathShape

namespace TsLeanCorpus.Apps.FieldPathShape
-- generated from apps/field-path-shape.ts — do not edit
def compareFieldPaths (specA : TsLean.Value specB : TsLean.Value) : JsResult Empty EnumALessBBLessAEqualIncomparable :=
  do
    let shapeOf_1 ← shapeOf specA
    let shapeOf_2 ← shapeOf specB
    let compareShapes_3 ← compareShapes shapeOf_1 shapeOf_2
    return compareShapes_3
def compareShapes (a : TsLean.Value b : TsLean.Value) : JsResult Empty EnumALessBBLessAEqualIncomparable :=
  do
    let samePath_4 ← samePath a.path b.path
    if samePath_4 then
      if «TsLean.Num.eq» a.reach b.reach then
        return «TsLean.JsString.ofUtf16» "Equal"
      return («TsLean.Num.lt» a.reach b.reach ↔ «TsLean.JsString.ofUtf16» "ALessB" | «TsLean.JsString.ofUtf16» "BLessA")
    let isStrictPrefix_5 ← isStrictPrefix a.path b.path
    if isStrictPrefix_5 then
      return («TsLean.Num.eq» a.reach «TsLean.es_Number_POSITIVE_INFINITY» ↔ «TsLean.JsString.ofUtf16» "BLessA" | «TsLean.JsString.ofUtf16» "Incomparable")
    let isStrictPrefix_6 ← isStrictPrefix b.path a.path
    if isStrictPrefix_6 then
      return («TsLean.Num.eq» b.reach «TsLean.es_Number_POSITIVE_INFINITY» ↔ «TsLean.JsString.ofUtf16» "ALessB" | «TsLean.JsString.ofUtf16» "Incomparable")
    return «TsLean.JsString.ofUtf16» "Incomparable"
inductive Thrown_isStrictPrefix where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def isStrictPrefix (shorter : TsLean.Value longer : TsLean.Value) : JsResult Thrown_isStrictPrefix Bool :=
  do
    let ext_es_ReadonlyArray_prototype_every_8 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_every (fun segment i => do
  let idx_7 ← TsLean.Array.atIndex longer i
  (segment == idx_7))
    return («TsLean.Num.lt» shorter.length longer.length && ext_es_ReadonlyArray_prototype_every_8)
def parseFieldPath (spec : TsLean.Value) : JsResult Empty TsLean.Value :=
  do
    let split_9 ← TsLean.es_String_prototype.split spec «TsLean.JsString.ofUtf16» "."
    return split_9
inductive Thrown_samePath where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def samePath (a : TsLean.Value b : TsLean.Value) : JsResult Thrown_samePath Bool :=
  do
    let ext_es_ReadonlyArray_prototype_every_11 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_every (fun segment i => do
  let idx_10 ← TsLean.Array.atIndex b i
  (segment == idx_10))
    return («TsLean.Num.eq» a.length b.length && ext_es_ReadonlyArray_prototype_every_11)
def shapeOf (spec : TsLean.Value) : JsResult Empty RecordPathReach :=
  do
    let parseFieldPath_12 ← parseFieldPath spec
    let segments ← parseFieldPath_12
    let idx_13 ← TsLean.Array.atIndex segments «TsLean.Num.sub» segments.length «TsLean.Num.ofInt» "1"
    let terminal ← idx_13
    if (terminal == «TsLean.JsString.ofUtf16» "*") then
      let ext_es_ReadonlyArray_prototype_slice_14 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_slice «TsLean.Num.ofInt» "0" «TsLean.Num.neg» «TsLean.Num.ofInt» "1"
      return «TsLeanCorpus.RecordPathReach.mk» ext_es_ReadonlyArray_prototype_slice_14 «TsLean.Num.ofInt» "1"
    if (terminal == «TsLean.JsString.ofUtf16» "**") then
      let ext_es_ReadonlyArray_prototype_slice_15 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_slice «TsLean.Num.ofInt» "0" «TsLean.Num.neg» «TsLean.Num.ofInt» "1"
      return «TsLeanCorpus.RecordPathReach.mk» ext_es_ReadonlyArray_prototype_slice_15 «TsLean.es_Number_POSITIVE_INFINITY»
    return «TsLeanCorpus.RecordPathReach.mk» segments «TsLean.es_Number_POSITIVE_INFINITY»
end TsLeanCorpus.Apps.FieldPathShape

namespace TsLeanCorpus.Apps.FieldPathShape
-- extern signatures for apps/field-path-shape.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.slice
-- extern x:es/ReadonlyArray#prototype.every
-- extern x:es/ReadonlyArray#prototype.every
end TsLeanCorpus.Apps.FieldPathShape
