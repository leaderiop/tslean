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
def clampDepth {ε : Type} (depth : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=
  do
    return (if (TsLean.JsNum.isNaN depth) then (TsLean.JsNum.int 0) else depth)
def isBoundedValue {ε : Type} (value : TsLean.JsNum) (bound : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let and_2 ← if ((TsLean.JsNum.isFinite value) && (TsLean.JsNum.isFinite bound)) then do
        let ge_1 ← TsLean.JsNum.ge value bound
        pure ge_1
      else do
        pure false
    return and_2
def isInvalidPermits {ε : Type} (permits : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let and_4 ← if (TsLean.JsNum.isInteger permits) then do
        let gt_3 ← TsLean.JsNum.gt permits (TsLean.JsNum.int 0)
        pure gt_3
      else do
        pure false
    return (!and_4)
def isValidPermits {ε : Type} (permits : TsLean.JsNum) : TsLean.JsResult ε Bool :=
  do
    let and_6 ← if (TsLean.JsNum.isInteger permits) then do
        let gt_5 ← TsLean.JsNum.gt permits (TsLean.JsNum.int 0)
        pure gt_5
      else do
        pure false
    return and_6
end TsLeanCorpus.Apps.NumberGuardErasure

namespace TsLeanCorpus.Apps.NumberGuardErasure
-- extern signatures for apps/number-guard-erasure.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.NumberGuardErasure
