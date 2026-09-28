import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.NumberGuardErasure
-- generated from apps/number-guard-erasure.ts — do not edit
end TsLeanCorpus.Apps.NumberGuardErasure

namespace TsLeanCorpus.Apps.NumberGuardErasure
-- generated from apps/number-guard-erasure.ts — do not edit
inductive Thrown_clampDepth where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def clampDepth (depth : TsLean.Value) : JsResult Thrown_clampDepth TsLean.JsNum :=
  do
    let ext_es_NumberConstructor_isNaN_1 ← TsLeanCorpus.External.ext_es_NumberConstructor_isNaN depth
    return (ext_es_NumberConstructor_isNaN_1 ↔ «TsLean.Num.ofInt» "0" | depth)
inductive Thrown_isBoundedValue where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def isBoundedValue (value : TsLean.Value bound : TsLean.Value) : JsResult Thrown_isBoundedValue Bool :=
  do
    let ext_es_NumberConstructor_isFinite_2 ← TsLeanCorpus.External.ext_es_NumberConstructor_isFinite value
    let ext_es_NumberConstructor_isFinite_3 ← TsLeanCorpus.External.ext_es_NumberConstructor_isFinite bound
    return ((ext_es_NumberConstructor_isFinite_2 && ext_es_NumberConstructor_isFinite_3) && «TsLean.Num.ge» value bound)
inductive Thrown_isInvalidPermits where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def isInvalidPermits (permits : TsLean.Value) : JsResult Thrown_isInvalidPermits Bool :=
  do
    let ext_es_NumberConstructor_isInteger_4 ← TsLeanCorpus.External.ext_es_NumberConstructor_isInteger permits
    return «!» (ext_es_NumberConstructor_isInteger_4 && «TsLean.Num.gt» permits «TsLean.Num.ofInt» "0")
inductive Thrown_isValidPermits where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def isValidPermits (permits : TsLean.Value) : JsResult Thrown_isValidPermits Bool :=
  do
    let ext_es_NumberConstructor_isInteger_5 ← TsLeanCorpus.External.ext_es_NumberConstructor_isInteger permits
    return (ext_es_NumberConstructor_isInteger_5 && «TsLean.Num.gt» permits «TsLean.Num.ofInt» "0")
end TsLeanCorpus.Apps.NumberGuardErasure

namespace TsLeanCorpus.Apps.NumberGuardErasure
-- extern signatures for apps/number-guard-erasure.ts (T-P2-07 regeneration)
-- extern x:es/NumberConstructor#isInteger
-- extern x:es/NumberConstructor#isFinite
-- extern x:es/NumberConstructor#isNaN
-- extern x:es/NumberConstructor#isInteger
end TsLeanCorpus.Apps.NumberGuardErasure
