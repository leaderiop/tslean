import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.PaymentService
-- generated from apps/payment-service.ts — do not edit
structure Record_RecordPaymentIdReceipt where
  paymentId : TsLean.JsString
  receipt : TsLean.JsString
  deriving Repr, BEq
structure Record_RecordChargesPayments where
  charges : (List Record_RecordPaymentIdReceipt)
  payments : (List Record_RecordPaymentIdReceipt)
  deriving Repr, BEq
structure Record_Record_tagChargesIssuedReceiptState where
  _tag : TsLean.JsString
  state : Record_RecordChargesPayments
  receipt : TsLean.JsString
  chargesIssued : TsLean.JsNum
  deriving Repr, BEq
end TsLeanCorpus.Apps.PaymentService

namespace TsLeanCorpus.Apps.PaymentService
-- generated from apps/payment-service.ts — do not edit
def initialPaymentState : Record_RecordChargesPayments := ({ charges := (TsLean.List.ofArray []), payments := (TsLean.List.ofArray []) } : Record_RecordChargesPayments)
def findReceipt (state : Record_RecordChargesPayments) (paymentId : TsLean.JsString) : TsLean.JsResult TsLean.TslValue (Option TsLean.JsString) :=
  do
    let es_ReadonlyArray_prototype_find_1 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_97d8dff4 state.payments (fun (p : Record_RecordPaymentIdReceipt) => do
        pure (p.paymentId == paymentId))
    let hit := es_ReadonlyArray_prototype_find_1
    if (hit).isNone then
      return none
    let hit_some_2 ← hit.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    return (some hit_some_2.receipt)
def makeReceipt {ε : Type} (n : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let str_3 ← TsLean.JsNum.toJsString n
    return (TsLean.JsString.append (TsLean.JsString.ofUtf16 "R-") (TsLean.JsString.ofUtf16 str_3))
def withStoredReceipt {ε : Type} (state : Record_RecordChargesPayments) (paymentId : TsLean.JsString) (receipt : TsLean.JsString) : TsLean.JsResult ε Record_RecordChargesPayments :=
  do
    return ({ state with payments := (state.payments ++ (TsLean.List.ofArray [({ paymentId := paymentId, receipt := receipt } : Record_RecordPaymentIdReceipt)])) } : Record_RecordChargesPayments)
end TsLeanCorpus.Apps.PaymentService

namespace TsLeanCorpus.Apps.PaymentService
-- extern signatures for apps/payment-service.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.find
end TsLeanCorpus.Apps.PaymentService
