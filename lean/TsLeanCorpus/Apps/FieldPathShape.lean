import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.FieldPathShape
-- generated from apps/field-path-shape.ts — do not edit
/-- `EnumALessBBLessAEqualIncomparable`: a union of string literals (ALessB | BLessA | Equal | Incomparable). -/
abbrev Enum_EnumALessBBLessAEqualIncomparable := TsLean.JsString
/-- `SpecShape`: the canonical shape `Shape_path_reach_c86a7ff3` (structural identity, T-P2-09-F4). -/
abbrev Record_SpecShape := TsLeanCorpus.Shapes.Shape_path_reach_c86a7ff3
/-- `EnumALessBBLessA`: a union of string literals (ALessB | BLessA). -/
abbrev Enum_EnumALessBBLessA := TsLean.JsString
/-- `EnumBLessAIncomparable`: a union of string literals (BLessA | Incomparable). -/
abbrev Enum_EnumBLessAIncomparable := TsLean.JsString
/-- `EnumALessBIncomparable`: a union of string literals (ALessB | Incomparable). -/
abbrev Enum_EnumALessBIncomparable := TsLean.JsString
end TsLeanCorpus.Apps.FieldPathShape

namespace TsLeanCorpus.Apps.FieldPathShape
-- generated from apps/field-path-shape.ts — do not edit
def samePath {ε : Type} (a : (List TsLean.JsString)) (b : (List TsLean.JsString)) : TsLean.JsResult ε Bool :=
  do
    let eq_1 ← TsLean.JsNum.strictEq (TsLean.Array.length a) (TsLean.Array.length b)
    let and_5 ← if eq_1 then do
        let everyIdxM_4 ← TsLean.Array.everyIdxM (fun (segment : TsLean.JsString) (i : TsLean.JsNum) => do
            let idx_2 ← TsLean.Array.atIndex b i
            let idx_some_3 ← idx_2.getDM (TsLean.failModel TsLean.ModelError.unsupported)
            pure (segment == idx_some_3)) a
        pure everyIdxM_4
      else do
        pure false
    return and_5
def isStrictPrefix {ε : Type} (shorter : (List TsLean.JsString)) (longer : (List TsLean.JsString)) : TsLean.JsResult ε Bool :=
  do
    let lt_6 ← TsLean.JsNum.lt (TsLean.Array.length shorter) (TsLean.Array.length longer)
    let and_10 ← if lt_6 then do
        let everyIdxM_9 ← TsLean.Array.everyIdxM (fun (segment : TsLean.JsString) (i : TsLean.JsNum) => do
            let idx_7 ← TsLean.Array.atIndex longer i
            let idx_some_8 ← idx_7.getDM (TsLean.failModel TsLean.ModelError.unsupported)
            pure (segment == idx_some_8)) shorter
        pure everyIdxM_9
      else do
        pure false
    return and_10
def compareShapes {ε : Type} (a : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape) (b : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape) : TsLean.JsResult ε TsLeanCorpus.Apps.FieldPathShape.Enum_EnumALessBBLessAEqualIncomparable :=
  do
    let samePath_11 ← TsLeanCorpus.Apps.FieldPathShape.samePath a.path b.path
    if samePath_11 then
      let eq_12 ← TsLean.JsNum.strictEq a.reach b.reach
      if eq_12 then
        return (TsLean.JsString.ofUtf16 "Equal")
      let lt_13 ← TsLean.JsNum.lt a.reach b.reach
      return (if lt_13 then (TsLean.JsString.ofUtf16 "ALessB") else (TsLean.JsString.ofUtf16 "BLessA"))
    let isStrictPrefix_14 ← TsLeanCorpus.Apps.FieldPathShape.isStrictPrefix a.path b.path
    if isStrictPrefix_14 then
      let eq_15 ← TsLean.JsNum.strictEq a.reach TsLean.JsNum.posInf
      return (if eq_15 then (TsLean.JsString.ofUtf16 "BLessA") else (TsLean.JsString.ofUtf16 "Incomparable"))
    let isStrictPrefix_16 ← TsLeanCorpus.Apps.FieldPathShape.isStrictPrefix b.path a.path
    if isStrictPrefix_16 then
      let eq_17 ← TsLean.JsNum.strictEq b.reach TsLean.JsNum.posInf
      return (if eq_17 then (TsLean.JsString.ofUtf16 "ALessB") else (TsLean.JsString.ofUtf16 "Incomparable"))
    return (TsLean.JsString.ofUtf16 "Incomparable")
def parseFieldPath {ε : Type} (spec : TsLean.JsString) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let split_18 ← TsLean.JsString.split spec (some (TsLean.JsString.ofUtf16 ".")) none
    return split_18
def shapeOf {ε : Type} (spec : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape :=
  do
    let parseFieldPath_19 ← TsLeanCorpus.Apps.FieldPathShape.parseFieldPath spec
    let segments := parseFieldPath_19
    let sub_20 ← TsLean.JsNum.sub (TsLean.Array.length segments) (TsLean.JsNum.int 1)
    let idx_21 ← TsLean.Array.atIndex segments sub_20
    let terminal := idx_21
    let terminal_some_22 ← terminal.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (terminal_some_22 == (TsLean.JsString.ofUtf16 "*")) then
      let neg_23 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
      let slice_24 ← TsLean.Array.slice segments (TsLean.JsNum.int 0) neg_23
      return ({ path := slice_24, reach := (TsLean.JsNum.int 1) } : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape)
    let terminal_some_25 ← terminal.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (terminal_some_25 == (TsLean.JsString.ofUtf16 "**")) then
      let neg_26 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
      let slice_27 ← TsLean.Array.slice segments (TsLean.JsNum.int 0) neg_26
      return ({ path := slice_27, reach := TsLean.JsNum.posInf } : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape)
    return ({ path := segments, reach := TsLean.JsNum.posInf } : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape)
def compareFieldPaths {ε : Type} (specA : TsLean.JsString) (specB : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.FieldPathShape.Enum_EnumALessBBLessAEqualIncomparable :=
  do
    let shapeOf_28 ← TsLeanCorpus.Apps.FieldPathShape.shapeOf specA
    let shapeOf_29 ← TsLeanCorpus.Apps.FieldPathShape.shapeOf specB
    let compareShapes_30 ← TsLeanCorpus.Apps.FieldPathShape.compareShapes shapeOf_28 shapeOf_29
    return compareShapes_30
end TsLeanCorpus.Apps.FieldPathShape

namespace TsLeanCorpus.Apps.FieldPathShape
-- extern signatures for apps/field-path-shape.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.FieldPathShape
