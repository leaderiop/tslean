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

namespace TsLeanCorpus.Apps.FieldPathShape.Codec
  -- codecs of apps/field-path-shape.ts's records and unions (T-VAL-05) — do not edit
  /-- `SpecShape` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_SpecShape (x : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("path", (TsLean.Oracle.encList TsLean.Oracle.encStr) x.path)] ++ [("reach", TsLean.Oracle.encNum x.reach)])
  /-- `{rec}` → `SpecShape`: declared fields only, required fields present. -/
  def dec_Record_SpecShape (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape := do
    let fields ← TsLean.Oracle.recFields ["path", "reach"] v
    let f0 ← TsLean.Oracle.reqField fields "path" (TsLean.Oracle.decList TsLean.Oracle.decStr)
    let f1 ← TsLean.Oracle.reqField fields "reach" TsLean.Oracle.decNum
    pure ({ path := f0, reach := f1 } : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape)
end TsLeanCorpus.Apps.FieldPathShape.Codec

namespace TsLeanCorpus.Apps.FieldPathShape
-- generated from apps/field-path-shape.ts — do not edit
def samePath {ε : Type} (a : (List TsLean.JsString)) (b : (List TsLean.JsString)) : TsLean.JsResult ε Bool :=
  do
    let eq_1 ← TsLean.JsNum.strictEq (TsLean.Array.length a) (TsLean.Array.length b)
    let and_3 ← if eq_1 then do
        let everyIdxM_2 ← TsLean.Array.everyIdxM (fun (segment : TsLean.JsString) (i : TsLean.JsNum) => do
            pure (segment == TsLean.Array.getIndex b i)) a
        pure everyIdxM_2
      else do
        pure false
    return and_3
def isStrictPrefix {ε : Type} (shorter : (List TsLean.JsString)) (longer : (List TsLean.JsString)) : TsLean.JsResult ε Bool :=
  do
    let lt_4 ← TsLean.JsNum.lt (TsLean.Array.length shorter) (TsLean.Array.length longer)
    let and_6 ← if lt_4 then do
        let everyIdxM_5 ← TsLean.Array.everyIdxM (fun (segment : TsLean.JsString) (i : TsLean.JsNum) => do
            pure (segment == TsLean.Array.getIndex longer i)) shorter
        pure everyIdxM_5
      else do
        pure false
    return and_6
def compareShapes {ε : Type} (a : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape) (b : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape) : TsLean.JsResult ε TsLeanCorpus.Apps.FieldPathShape.Enum_EnumALessBBLessAEqualIncomparable :=
  do
    let samePath_7 ← TsLeanCorpus.Apps.FieldPathShape.samePath a.path b.path
    if samePath_7 then
      let eq_8 ← TsLean.JsNum.strictEq a.reach b.reach
      if eq_8 then
        return (TsLean.JsString.ofUtf16 "Equal")
      let lt_9 ← TsLean.JsNum.lt a.reach b.reach
      return (if lt_9 then (TsLean.JsString.ofUtf16 "ALessB") else (TsLean.JsString.ofUtf16 "BLessA"))
    let isStrictPrefix_10 ← TsLeanCorpus.Apps.FieldPathShape.isStrictPrefix a.path b.path
    if isStrictPrefix_10 then
      let eq_11 ← TsLean.JsNum.strictEq a.reach TsLean.JsNum.posInf
      return (if eq_11 then (TsLean.JsString.ofUtf16 "BLessA") else (TsLean.JsString.ofUtf16 "Incomparable"))
    let isStrictPrefix_12 ← TsLeanCorpus.Apps.FieldPathShape.isStrictPrefix b.path a.path
    if isStrictPrefix_12 then
      let eq_13 ← TsLean.JsNum.strictEq b.reach TsLean.JsNum.posInf
      return (if eq_13 then (TsLean.JsString.ofUtf16 "ALessB") else (TsLean.JsString.ofUtf16 "Incomparable"))
    return (TsLean.JsString.ofUtf16 "Incomparable")
def parseFieldPath {ε : Type} (spec : TsLean.JsString) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let split_14 ← TsLean.JsString.split spec (some (TsLean.JsString.ofUtf16 ".")) none
    return split_14
def shapeOf {ε : Type} (spec : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape :=
  do
    let parseFieldPath_15 ← TsLeanCorpus.Apps.FieldPathShape.parseFieldPath spec
    let segments := parseFieldPath_15
    let sub_16 ← TsLean.JsNum.sub (TsLean.Array.length segments) (TsLean.JsNum.int 1)
    let terminal := TsLean.Array.getIndex segments sub_16
    if (terminal == (TsLean.JsString.ofUtf16 "*")) then
      let neg_17 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
      let slice_18 ← TsLean.Array.slice segments (TsLean.JsNum.int 0) neg_17
      return ({ path := slice_18, reach := (TsLean.JsNum.int 1) } : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape)
    if (terminal == (TsLean.JsString.ofUtf16 "**")) then
      let neg_19 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
      let slice_20 ← TsLean.Array.slice segments (TsLean.JsNum.int 0) neg_19
      return ({ path := slice_20, reach := TsLean.JsNum.posInf } : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape)
    return ({ path := segments, reach := TsLean.JsNum.posInf } : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape)
def compareFieldPaths {ε : Type} (specA : TsLean.JsString) (specB : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.FieldPathShape.Enum_EnumALessBBLessAEqualIncomparable :=
  do
    let shapeOf_21 ← TsLeanCorpus.Apps.FieldPathShape.shapeOf specA
    let shapeOf_22 ← TsLeanCorpus.Apps.FieldPathShape.shapeOf specB
    let compareShapes_23 ← TsLeanCorpus.Apps.FieldPathShape.compareShapes shapeOf_21 shapeOf_22
    return compareShapes_23
end TsLeanCorpus.Apps.FieldPathShape

namespace TsLeanCorpus.Apps.FieldPathShape
-- extern signatures for apps/field-path-shape.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.FieldPathShape
