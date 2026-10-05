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
    let and_4 ← if eq_1 then do
        let everyIdxM_3 ← TsLean.Array.everyIdxM (fun (segment : TsLean.JsString) (i : TsLean.JsNum) => do
            let idx_some_2 ← (TsLean.Array.getIndex b i).getDM (TsLean.failModel TsLean.ModelError.unsupported)
            pure (segment == idx_some_2)) a
        pure everyIdxM_3
      else do
        pure false
    return and_4
def isStrictPrefix {ε : Type} (shorter : (List TsLean.JsString)) (longer : (List TsLean.JsString)) : TsLean.JsResult ε Bool :=
  do
    let lt_5 ← TsLean.JsNum.lt (TsLean.Array.length shorter) (TsLean.Array.length longer)
    let and_8 ← if lt_5 then do
        let everyIdxM_7 ← TsLean.Array.everyIdxM (fun (segment : TsLean.JsString) (i : TsLean.JsNum) => do
            let idx_some_6 ← (TsLean.Array.getIndex longer i).getDM (TsLean.failModel TsLean.ModelError.unsupported)
            pure (segment == idx_some_6)) shorter
        pure everyIdxM_7
      else do
        pure false
    return and_8
def compareShapes {ε : Type} (a : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape) (b : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape) : TsLean.JsResult ε TsLeanCorpus.Apps.FieldPathShape.Enum_EnumALessBBLessAEqualIncomparable :=
  do
    let samePath_9 ← TsLeanCorpus.Apps.FieldPathShape.samePath a.path b.path
    if samePath_9 then
      let eq_10 ← TsLean.JsNum.strictEq a.reach b.reach
      if eq_10 then
        return (TsLean.JsString.ofUtf16 "Equal")
      let lt_11 ← TsLean.JsNum.lt a.reach b.reach
      return (if lt_11 then (TsLean.JsString.ofUtf16 "ALessB") else (TsLean.JsString.ofUtf16 "BLessA"))
    let isStrictPrefix_12 ← TsLeanCorpus.Apps.FieldPathShape.isStrictPrefix a.path b.path
    if isStrictPrefix_12 then
      let eq_13 ← TsLean.JsNum.strictEq a.reach TsLean.JsNum.posInf
      return (if eq_13 then (TsLean.JsString.ofUtf16 "BLessA") else (TsLean.JsString.ofUtf16 "Incomparable"))
    let isStrictPrefix_14 ← TsLeanCorpus.Apps.FieldPathShape.isStrictPrefix b.path a.path
    if isStrictPrefix_14 then
      let eq_15 ← TsLean.JsNum.strictEq b.reach TsLean.JsNum.posInf
      return (if eq_15 then (TsLean.JsString.ofUtf16 "ALessB") else (TsLean.JsString.ofUtf16 "Incomparable"))
    return (TsLean.JsString.ofUtf16 "Incomparable")
def parseFieldPath {ε : Type} (spec : TsLean.JsString) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let split_16 ← TsLean.JsString.split spec (some (TsLean.JsString.ofUtf16 ".")) none
    return split_16
def shapeOf {ε : Type} (spec : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape :=
  do
    let parseFieldPath_17 ← TsLeanCorpus.Apps.FieldPathShape.parseFieldPath spec
    let segments := parseFieldPath_17
    let sub_18 ← TsLean.JsNum.sub (TsLean.Array.length segments) (TsLean.JsNum.int 1)
    let terminal := TsLean.Array.getIndex segments sub_18
    let terminal_some_19 ← terminal.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (terminal_some_19 == (TsLean.JsString.ofUtf16 "*")) then
      let neg_20 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
      let slice_21 ← TsLean.Array.slice segments (TsLean.JsNum.int 0) neg_20
      return ({ path := slice_21, reach := (TsLean.JsNum.int 1) } : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape)
    let terminal_some_22 ← terminal.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    if (terminal_some_22 == (TsLean.JsString.ofUtf16 "**")) then
      let neg_23 ← TsLean.JsNum.neg (TsLean.JsNum.int 1)
      let slice_24 ← TsLean.Array.slice segments (TsLean.JsNum.int 0) neg_23
      return ({ path := slice_24, reach := TsLean.JsNum.posInf } : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape)
    return ({ path := segments, reach := TsLean.JsNum.posInf } : TsLeanCorpus.Apps.FieldPathShape.Record_SpecShape)
def compareFieldPaths {ε : Type} (specA : TsLean.JsString) (specB : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.FieldPathShape.Enum_EnumALessBBLessAEqualIncomparable :=
  do
    let shapeOf_25 ← TsLeanCorpus.Apps.FieldPathShape.shapeOf specA
    let shapeOf_26 ← TsLeanCorpus.Apps.FieldPathShape.shapeOf specB
    let compareShapes_27 ← TsLeanCorpus.Apps.FieldPathShape.compareShapes shapeOf_25 shapeOf_26
    return compareShapes_27
end TsLeanCorpus.Apps.FieldPathShape

namespace TsLeanCorpus.Apps.FieldPathShape
-- extern signatures for apps/field-path-shape.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.FieldPathShape
