import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.PaymentService
-- generated from apps/payment-service.ts — do not edit
end TsLeanCorpus.Apps.PaymentService

namespace TsLeanCorpus.Apps.PaymentService
-- generated from apps/payment-service.ts — do not edit
inductive Thrown_findReceipt where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def findReceipt (state : TsLean.Value paymentId : TsLean.Value) : JsResult Thrown_findReceipt TsLean.Value :=
  do
    let ext_es_ReadonlyArray_prototype_find_1 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun p => (p.paymentId == paymentId))
    let hit ← ext_es_ReadonlyArray_prototype_find_1
    if (hit == «TsLean.es_undefined_value») then
      return «TsLean.es_undefined_value»
    return hit.receipt
def makeReceipt (n : TsLean.Value) : JsResult Empty TsLean.JsString :=
  do
    return («TsLean.JsString.ofUtf16» «TsLean.JsString.ofUtf16» "R-" ++ «TsLean.JsString.ofUtf16» n)
def withStoredReceipt (state : TsLean.Value paymentId : TsLean.Value receipt : TsLean.Value) : JsResult Empty RecordChargesPayments :=
  do
    return «TsLean.Record.update» state { payments := «TsLean.List.ofArray» [state.payments, «TsLeanCorpus.RecordPaymentIdReceipt.mk»] }
end TsLeanCorpus.Apps.PaymentService

namespace TsLeanCorpus.Apps.PaymentService
-- extern signatures for apps/payment-service.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.find
end TsLeanCorpus.Apps.PaymentService
