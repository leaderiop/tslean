import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PaymentService
-- generated from apps/payment-service.ts — do not edit
/-- `Charge`: the canonical shape `Shape_paymentId_receipt_42c429e9` (structural identity, T-P2-09-F4). -/
abbrev Record_Charge := TsLeanCorpus.Shapes.Shape_paymentId_receipt_42c429e9
/-- `PaymentRecord`: the canonical shape `Shape_paymentId_receipt_42c429e9` (structural identity, T-P2-09-F4). -/
abbrev Record_PaymentRecord := TsLeanCorpus.Shapes.Shape_paymentId_receipt_42c429e9
/-- `PaymentState`: the canonical shape `Shape_charges_payments_7d05c9c0` (structural identity, T-P2-09-F4). -/
abbrev Record_PaymentState := TsLeanCorpus.Shapes.Shape_charges_payments_7d05c9c0
/-- `EnumChargedStored`: a union of string literals (Charged | Stored). -/
abbrev Enum_EnumChargedStored := TsLean.JsString
/-- `PaymentOutcome`: the canonical shape `Shape_tag_chargesIssued_receipt_state_c2834ea0` (structural identity, T-P2-09-F4). -/
abbrev Record_PaymentOutcome := TsLeanCorpus.Shapes.Shape_tag_chargesIssued_receipt_state_c2834ea0
/-- `RecordStored`: the canonical shape `Shape_chargesIssued_receipt_state_f12a4877` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordStored := TsLeanCorpus.Shapes.Shape_chargesIssued_receipt_state_f12a4877
/-- `RecordCharged`: the canonical shape `Shape_chargesIssued_receipt_state_f12a4877` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordCharged := TsLeanCorpus.Shapes.Shape_chargesIssued_receipt_state_f12a4877
/-- `UnionStoredCharged`: tagged union (tag `_tag`), one constructor per variant (T-P0-29). -/
inductive Union_UnionStoredCharged where
  | Stored (v : TsLeanCorpus.Apps.PaymentService.Record_RecordStored)
  | Charged (v : TsLeanCorpus.Apps.PaymentService.Record_RecordCharged)
def Union_UnionStoredCharged.tsTag : TsLeanCorpus.Apps.PaymentService.Union_UnionStoredCharged → TsLean.JsString
  | .Stored _ => (TsLean.JsString.ofUtf16 "Stored")
  | .Charged _ => (TsLean.JsString.ofUtf16 "Charged")
def Union_UnionStoredCharged.tsAs_Stored : TsLeanCorpus.Apps.PaymentService.Union_UnionStoredCharged → Option TsLeanCorpus.Apps.PaymentService.Record_RecordStored
  | .Stored v => some v
  | _ => none
def Union_UnionStoredCharged.tsAs_Charged : TsLeanCorpus.Apps.PaymentService.Union_UnionStoredCharged → Option TsLeanCorpus.Apps.PaymentService.Record_RecordCharged
  | .Charged v => some v
  | _ => none
/-- `RecordPaymentIdReceipt`: the canonical shape `Shape_paymentId_receipt_42c429e9` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordPaymentIdReceipt := TsLeanCorpus.Shapes.Shape_paymentId_receipt_42c429e9
end TsLeanCorpus.Apps.PaymentService

namespace TsLeanCorpus.Apps.PaymentService
-- generated from apps/payment-service.ts — do not edit
def initialPaymentState : TsLeanCorpus.Apps.PaymentService.Record_PaymentState := ({ charges := (TsLean.List.ofArray []), payments := (TsLean.List.ofArray []) } : TsLeanCorpus.Apps.PaymentService.Record_PaymentState)
def findReceipt {ε : Type} (state : TsLeanCorpus.Apps.PaymentService.Record_PaymentState) (paymentId : TsLean.JsString) : TsLean.JsResult ε (Option TsLean.JsString) :=
  do
    let findM_1 ← TsLean.Array.findM (fun (p : TsLeanCorpus.Apps.PaymentService.Record_PaymentRecord) => do
        pure (p.paymentId == paymentId)) state.payments
    let hit := findM_1
    if (hit).isNone then
      return none
    let hit_some_2 ← hit.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    return (some hit_some_2.receipt)
def makeReceipt {ε : Type} (n : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=
  do
    let str_3 ← TsLean.JsNum.toJsString n
    return (TsLean.JsString.append (TsLean.JsString.ofUtf16 "R-") (TsLean.JsString.ofUtf16 str_3))
def withStoredReceipt {ε : Type} (state : TsLeanCorpus.Apps.PaymentService.Record_PaymentState) (paymentId : TsLean.JsString) (receipt : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.PaymentService.Record_PaymentState :=
  do
    return ({ state with payments := (state.payments ++ (TsLean.List.ofArray [({ paymentId := paymentId, receipt := receipt } : TsLeanCorpus.Apps.PaymentService.Record_RecordPaymentIdReceipt)])) } : TsLeanCorpus.Apps.PaymentService.Record_PaymentState)
end TsLeanCorpus.Apps.PaymentService

namespace TsLeanCorpus.Apps.PaymentService
-- extern signatures for apps/payment-service.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PaymentService
