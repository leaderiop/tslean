import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.NumberGuardErasure
-- generated from apps/number-guard-erasure.ts — do not edit
end TsLeanCorpus.Apps.NumberGuardErasure

namespace TsLeanCorpus.Apps.NumberGuardErasure
-- generated from apps/number-guard-erasure.ts — do not edit
def clampDepth (depth : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=
  do
    let es_NumberConstructor_isNaN_1 ← TsLeanCorpus.External.ext_es_NumberConstructor_isNaN_0da01d74 depth
    return (if es_NumberConstructor_isNaN_1 then (TsLean.JsNum.int 0) else depth)
def isBoundedValue (value : TsLean.JsNum) (bound : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    let es_NumberConstructor_isFinite_2 ← TsLeanCorpus.External.ext_es_NumberConstructor_isFinite_0da01d74 value
    let and_4 ← if es_NumberConstructor_isFinite_2 then do
        let es_NumberConstructor_isFinite_3 ← TsLeanCorpus.External.ext_es_NumberConstructor_isFinite_0da01d74 bound
        pure es_NumberConstructor_isFinite_3
      else do
        pure false
    let and_6 ← if and_4 then do
        let ge_5 ← TsLean.JsNum.ge value bound
        pure ge_5
      else do
        pure false
    return and_6
def isInvalidPermits (permits : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    let es_NumberConstructor_isInteger_7 ← TsLeanCorpus.External.ext_es_NumberConstructor_isInteger_0da01d74 permits
    let and_9 ← if es_NumberConstructor_isInteger_7 then do
        let gt_8 ← TsLean.JsNum.gt permits (TsLean.JsNum.int 0)
        pure gt_8
      else do
        pure false
    return (!and_9)
def isValidPermits (permits : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue Bool :=
  do
    let es_NumberConstructor_isInteger_10 ← TsLeanCorpus.External.ext_es_NumberConstructor_isInteger_0da01d74 permits
    let and_12 ← if es_NumberConstructor_isInteger_10 then do
        let gt_11 ← TsLean.JsNum.gt permits (TsLean.JsNum.int 0)
        pure gt_11
      else do
        pure false
    return and_12
end TsLeanCorpus.Apps.NumberGuardErasure

namespace TsLeanCorpus.Apps.NumberGuardErasure
-- extern signatures for apps/number-guard-erasure.ts (T-P2-07 regeneration)
-- extern x:es/NumberConstructor#isInteger
-- extern x:es/NumberConstructor#isFinite
-- extern x:es/NumberConstructor#isNaN
-- extern x:es/NumberConstructor#isInteger
end TsLeanCorpus.Apps.NumberGuardErasure
