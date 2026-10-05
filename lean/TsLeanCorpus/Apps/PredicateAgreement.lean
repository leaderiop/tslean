import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PredicateAgreement
-- generated from apps/predicate-agreement.ts — do not edit
/-- `EnumEqGteLtNeq`: a union of string literals (Eq | Gte | Lt | Neq). -/
abbrev Enum_EnumEqGteLtNeq := TsLean.JsString
/-- `Compare`: the canonical shape `Shape_bound_op_1acdda18` (structural identity, T-P2-09-F4). -/
abbrev Record_Compare := TsLeanCorpus.Shapes.Shape_bound_op_1acdda18
/-- `RowFilter`: the canonical shape `Shape_op_value_3f08a928` (structural identity, T-P2-09-F4). -/
abbrev Record_RowFilter := TsLeanCorpus.Shapes.Shape_op_value_3f08a928
/-- `EnumGteLtNeq`: a union of string literals (Gte | Lt | Neq). -/
abbrev Enum_EnumGteLtNeq := TsLean.JsString
/-- `EnumGteLt`: a union of string literals (Gte | Lt). -/
abbrev Enum_EnumGteLt := TsLean.JsString
end TsLeanCorpus.Apps.PredicateAgreement

namespace TsLeanCorpus.Apps.PredicateAgreement.Codec
  -- codecs of apps/predicate-agreement.ts's records and unions (T-VAL-05) — do not edit
  /-- `Compare` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Compare (x : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("op", TsLean.Oracle.encStr x.op)] ++ [("bound", TsLean.Oracle.encNum x.bound)])
  /-- `{rec}` → `Compare`: declared fields only, required fields present. -/
  def dec_Record_Compare (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PredicateAgreement.Record_Compare := do
    let fields ← TsLean.Oracle.recFields ["op", "bound"] v
    let f0 ← TsLean.Oracle.reqField fields "op" (TsLean.Oracle.decEnum ["Eq", "Gte", "Lt", "Neq"])
    let f1 ← TsLean.Oracle.reqField fields "bound" TsLean.Oracle.decNum
    pure ({ op := f0, bound := f1 } : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare)
  /-- `RowFilter` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RowFilter (x : TsLeanCorpus.Apps.PredicateAgreement.Record_RowFilter) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("op", TsLean.Oracle.encStr x.op)] ++ [("value", TsLean.Oracle.encNum x.value)])
  /-- `{rec}` → `RowFilter`: declared fields only, required fields present. -/
  def dec_Record_RowFilter (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PredicateAgreement.Record_RowFilter := do
    let fields ← TsLean.Oracle.recFields ["op", "value"] v
    let f0 ← TsLean.Oracle.reqField fields "op" (TsLean.Oracle.decEnum ["Eq", "Gte", "Lt", "Neq"])
    let f1 ← TsLean.Oracle.reqField fields "value" TsLean.Oracle.decNum
    pure ({ op := f0, value := f1 } : TsLeanCorpus.Apps.PredicateAgreement.Record_RowFilter)
end TsLeanCorpus.Apps.PredicateAgreement.Codec

namespace TsLeanCorpus.Apps.PredicateAgreement
-- generated from apps/predicate-agreement.ts — do not edit
def compileLeaf {ε : Type} (c : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) : TsLean.JsResult ε TsLeanCorpus.Apps.PredicateAgreement.Record_RowFilter :=
  do
    return ({ op := c.op, value := c.bound } : TsLeanCorpus.Apps.PredicateAgreement.Record_RowFilter)
def evalMatcher {ε : Type} (c : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    if (c.op == (TsLean.JsString.ofUtf16 "Eq")) then
      let eq_1 ← TsLean.JsNum.strictEq c.bound field
      return eq_1
    if (c.op == (TsLean.JsString.ofUtf16 "Neq")) then
      let ne_2 ← TsLean.JsNum.strictEq c.bound field
      return (!ne_2)
    if (c.op == (TsLean.JsString.ofUtf16 "Gte")) then
      let ge_3 ← TsLean.JsNum.ge field c.bound
      return ge_3
    let lt_4 ← TsLean.JsNum.lt field c.bound
    return lt_4
def evalAll2 {ε : Type} (p : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) (q : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let evalMatcher_5 ← TsLeanCorpus.Apps.PredicateAgreement.evalMatcher p field
    let a := evalMatcher_5
    let evalMatcher_6 ← TsLeanCorpus.Apps.PredicateAgreement.evalMatcher q field
    let b := evalMatcher_6
    if (a == false) then
      return false
    return b
def evalAny2 {ε : Type} (p : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) (q : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let evalMatcher_7 ← TsLeanCorpus.Apps.PredicateAgreement.evalMatcher p field
    let a := evalMatcher_7
    if (a == true) then
      return true
    let evalMatcher_8 ← TsLeanCorpus.Apps.PredicateAgreement.evalMatcher q field
    return evalMatcher_8
def evalNegate {ε : Type} (p : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let evalMatcher_9 ← TsLeanCorpus.Apps.PredicateAgreement.evalMatcher p field
    let a := evalMatcher_9
    if (a == false) then
      return true
    return false
def explainCompare {ε : Type} (c : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let str_10 ← TsLean.JsNum.toJsString c.bound
    return (TsLean.List.ofArray [(TsLean.JsString.append (TsLean.JsString.append (TsLean.JsString.append (TsLean.JsString.ofUtf16 "Compare ") c.op) (TsLean.JsString.ofUtf16 " ")) (TsLean.JsString.ofUtf16 str_10))])
def explainAll2 {ε : Type} (p : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) (q : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let self := (TsLean.List.ofArray [(TsLean.JsString.ofUtf16 "AllOf")])
    let explainCompare_11 ← TsLeanCorpus.Apps.PredicateAgreement.explainCompare p
    let withLeft := (self ++ explainCompare_11)
    let explainCompare_12 ← TsLeanCorpus.Apps.PredicateAgreement.explainCompare q
    return (withLeft ++ explainCompare_12)
def explainAny2 {ε : Type} (p : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) (q : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let self := (TsLean.List.ofArray [(TsLean.JsString.ofUtf16 "AnyOf")])
    let explainCompare_13 ← TsLeanCorpus.Apps.PredicateAgreement.explainCompare p
    let withLeft := (self ++ explainCompare_13)
    let explainCompare_14 ← TsLeanCorpus.Apps.PredicateAgreement.explainCompare q
    return (withLeft ++ explainCompare_14)
def explainNegate {ε : Type} (p : TsLeanCorpus.Apps.PredicateAgreement.Record_Compare) : TsLean.JsResult ε (List TsLean.JsString) :=
  do
    let self := (TsLean.List.ofArray [(TsLean.JsString.ofUtf16 "Negate")])
    let explainCompare_15 ← TsLeanCorpus.Apps.PredicateAgreement.explainCompare p
    return (self ++ explainCompare_15)
def runFilter {ε : Type} (p : TsLeanCorpus.Apps.PredicateAgreement.Record_RowFilter) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    if (p.op == (TsLean.JsString.ofUtf16 "Eq")) then
      let eq_16 ← TsLean.JsNum.strictEq p.value field
      return eq_16
    if (p.op == (TsLean.JsString.ofUtf16 "Neq")) then
      let ne_17 ← TsLean.JsNum.strictEq p.value field
      return (!ne_17)
    if (p.op == (TsLean.JsString.ofUtf16 "Gte")) then
      let ge_18 ← TsLean.JsNum.ge field p.value
      return ge_18
    let lt_19 ← TsLean.JsNum.lt field p.value
    return lt_19
def runAll2 {ε : Type} (p : TsLeanCorpus.Apps.PredicateAgreement.Record_RowFilter) (q : TsLeanCorpus.Apps.PredicateAgreement.Record_RowFilter) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let runFilter_20 ← TsLeanCorpus.Apps.PredicateAgreement.runFilter p field
    let a := runFilter_20
    let runFilter_21 ← TsLeanCorpus.Apps.PredicateAgreement.runFilter q field
    let b := runFilter_21
    if (a == false) then
      return false
    return b
def runAny2 {ε : Type} (p : TsLeanCorpus.Apps.PredicateAgreement.Record_RowFilter) (q : TsLeanCorpus.Apps.PredicateAgreement.Record_RowFilter) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let runFilter_22 ← TsLeanCorpus.Apps.PredicateAgreement.runFilter p field
    let a := runFilter_22
    if (a == true) then
      return true
    let runFilter_23 ← TsLeanCorpus.Apps.PredicateAgreement.runFilter q field
    return runFilter_23
def runNegate {ε : Type} (p : TsLeanCorpus.Apps.PredicateAgreement.Record_RowFilter) (field : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let runFilter_24 ← TsLeanCorpus.Apps.PredicateAgreement.runFilter p field
    let a := runFilter_24
    if (a == false) then
      return true
    return false
end TsLeanCorpus.Apps.PredicateAgreement

namespace TsLeanCorpus.Apps.PredicateAgreement
-- extern signatures for apps/predicate-agreement.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PredicateAgreement
