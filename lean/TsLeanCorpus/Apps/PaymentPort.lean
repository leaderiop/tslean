import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PaymentPort
-- generated from apps/payment-port.ts — do not edit
/-- `RecordPaymentIdReceipt`: the canonical shape `Shape_paymentId_receipt_42c429e9` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordPaymentIdReceipt := TsLeanCorpus.Shapes.Shape_paymentId_receipt_42c429e9
/-- `RecordChargesPayments`: the canonical shape `Shape_charges_payments_7d05c9c0` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordChargesPayments := TsLeanCorpus.Shapes.Shape_charges_payments_7d05c9c0
/-- `Record_tagChargesIssuedReceiptState`: the canonical shape `Shape_tag_chargesIssued_receipt_state_c2834ea0` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagChargesIssuedReceiptState := TsLeanCorpus.Shapes.Shape_tag_chargesIssued_receipt_state_c2834ea0
/-- `RecordAuthCode`: the canonical shape `Shape_authCode_bdf0ab41` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordAuthCode := TsLeanCorpus.Shapes.Shape_authCode_bdf0ab41
/-- `Charge`: the canonical shape `Shape_paymentId_receipt_42c429e9` (structural identity, T-P2-09-F4). -/
abbrev Record_Charge := TsLeanCorpus.Shapes.Shape_paymentId_receipt_42c429e9
/-- `PaymentState`: the canonical shape `Shape_charges_payments_7d05c9c0` (structural identity, T-P2-09-F4). -/
abbrev Record_PaymentState := TsLeanCorpus.Shapes.Shape_charges_payments_7d05c9c0
/-- `PaymentOutcome`: the canonical shape `Shape_tag_chargesIssued_receipt_state_c2834ea0` (structural identity, T-P2-09-F4). -/
abbrev Record_PaymentOutcome := TsLeanCorpus.Shapes.Shape_tag_chargesIssued_receipt_state_c2834ea0
/-- `GatewayResult`: the canonical shape `Shape_authCode_bdf0ab41` (structural identity, T-P2-09-F4). -/
abbrev Record_GatewayResult := TsLeanCorpus.Shapes.Shape_authCode_bdf0ab41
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
