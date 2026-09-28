import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.PredicateAgreement
-- generated from apps/predicate-agreement.ts — do not edit
end TsLeanCorpus.Apps.PredicateAgreement

namespace TsLeanCorpus.Apps.PredicateAgreement
-- generated from apps/predicate-agreement.ts — do not edit
def compileLeaf (c : TsLean.Value) : JsResult Empty RecordOpValue :=
  do
    return «TsLeanCorpus.RecordOpValue.mk» c.op c.bound
def evalAll2 (p : TsLean.Value q : TsLean.Value field : TsLean.Value) : JsResult Empty Bool :=
  do
    let evalMatcher_1 ← evalMatcher p field
    let a ← evalMatcher_1
    let evalMatcher_2 ← evalMatcher q field
    let b ← evalMatcher_2
    if (a == false) then
      return false
    return b
def evalAny2 (p : TsLean.Value q : TsLean.Value field : TsLean.Value) : JsResult Empty Bool :=
  do
    let evalMatcher_3 ← evalMatcher p field
    let a ← evalMatcher_3
    if (a == true) then
      return true
    let evalMatcher_4 ← evalMatcher q field
    return evalMatcher_4
def evalMatcher (c : TsLean.Value field : TsLean.Value) : JsResult Empty Bool :=
  do
    if (c.op == «TsLean.JsString.ofUtf16» "Eq") then
      return «TsLean.Num.eq» c.bound field
    if (c.op == «TsLean.JsString.ofUtf16» "Neq") then
      return «TsLean.Num.ne» c.bound field
    if (c.op == «TsLean.JsString.ofUtf16» "Gte") then
      return «TsLean.Num.ge» field c.bound
    return «TsLean.Num.lt» field c.bound
def evalNegate (p : TsLean.Value field : TsLean.Value) : JsResult Empty Bool :=
  do
    let evalMatcher_5 ← evalMatcher p field
    let a ← evalMatcher_5
    if (a == false) then
      return true
    return false
def explainAll2 (p : TsLean.Value q : TsLean.Value) : JsResult Empty TsLean.Value :=
  do
    let self := «TsLean.List.ofArray» [«TsLean.JsString.ofUtf16» "AllOf"]
    let explainCompare_6 ← explainCompare p
    let withLeft := «TsLean.List.ofArray» [self, explainCompare_6]
    let explainCompare_7 ← explainCompare q
    return «TsLean.List.ofArray» [withLeft, explainCompare_7]
def explainAny2 (p : TsLean.Value q : TsLean.Value) : JsResult Empty TsLean.Value :=
  do
    let self := «TsLean.List.ofArray» [«TsLean.JsString.ofUtf16» "AnyOf"]
    let explainCompare_8 ← explainCompare p
    let withLeft := «TsLean.List.ofArray» [self, explainCompare_8]
    let explainCompare_9 ← explainCompare q
    return «TsLean.List.ofArray» [withLeft, explainCompare_9]
def explainCompare (c : TsLean.Value) : JsResult Empty TsLean.Value :=
  do
    return «TsLean.List.ofArray» [(((«TsLean.JsString.ofUtf16» «TsLean.JsString.ofUtf16» "Compare " ++ «TsLean.JsString.ofUtf16» c.op) ++ «TsLean.JsString.ofUtf16» «TsLean.JsString.ofUtf16» " ") ++ «TsLean.JsString.ofUtf16» c.bound)]
def explainNegate (p : TsLean.Value) : JsResult Empty TsLean.Value :=
  do
    let self := «TsLean.List.ofArray» [«TsLean.JsString.ofUtf16» "Negate"]
    let explainCompare_10 ← explainCompare p
    return «TsLean.List.ofArray» [self, explainCompare_10]
def runAll2 (p : TsLean.Value q : TsLean.Value field : TsLean.Value) : JsResult Empty Bool :=
  do
    let runFilter_11 ← runFilter p field
    let a ← runFilter_11
    let runFilter_12 ← runFilter q field
    let b ← runFilter_12
    if (a == false) then
      return false
    return b
def runAny2 (p : TsLean.Value q : TsLean.Value field : TsLean.Value) : JsResult Empty Bool :=
  do
    let runFilter_13 ← runFilter p field
    let a ← runFilter_13
    if (a == true) then
      return true
    let runFilter_14 ← runFilter q field
    return runFilter_14
def runFilter (p : TsLean.Value field : TsLean.Value) : JsResult Empty Bool :=
  do
    if (p.op == «TsLean.JsString.ofUtf16» "Eq") then
      return «TsLean.Num.eq» p.value field
    if (p.op == «TsLean.JsString.ofUtf16» "Neq") then
      return «TsLean.Num.ne» p.value field
    if (p.op == «TsLean.JsString.ofUtf16» "Gte") then
      return «TsLean.Num.ge» field p.value
    return «TsLean.Num.lt» field p.value
def runNegate (p : TsLean.Value field : TsLean.Value) : JsResult Empty Bool :=
  do
    let runFilter_15 ← runFilter p field
    let a ← runFilter_15
    if (a == false) then
      return true
    return false
end TsLeanCorpus.Apps.PredicateAgreement

namespace TsLeanCorpus.Apps.PredicateAgreement
-- extern signatures for apps/predicate-agreement.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PredicateAgreement
