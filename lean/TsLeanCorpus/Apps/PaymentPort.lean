import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.PaymentPort
-- generated from apps/payment-port.ts — do not edit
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
structure Record_RecordAuthCode where
  authCode : TsLean.JsString
  deriving Repr, BEq
end TsLeanCorpus.Apps.PaymentPort

namespace TsLeanCorpus.Apps.PaymentPort
-- generated from apps/payment-port.ts — do not edit
def findReceipt {ε : Type} (state : Record_RecordChargesPayments) (paymentId : TsLean.JsString) : TsLean.JsResult ε (Option TsLean.JsString) :=
  do
    let findM_1 ← TsLean.Array.findM (fun (p : Record_RecordPaymentIdReceipt) => do
        pure (p.paymentId == paymentId)) state.payments
    let hit := findM_1
    if (hit).isNone then
      return none
    let hit_some_2 ← hit.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    return (some hit_some_2.receipt)
end TsLeanCorpus.Apps.PaymentPort

namespace TsLeanCorpus.Apps.PaymentPort
-- extern signatures for apps/payment-port.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PaymentPort
