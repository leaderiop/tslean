import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.PaymentPort
-- generated from apps/payment-port.ts — do not edit
/-- `Charge`: the canonical shape `Shape_paymentId_receipt_42c429e9` (structural identity, T-P2-09-F4). -/
abbrev Record_Charge := TsLeanCorpus.Shapes.Shape_paymentId_receipt_42c429e9
/-- `PaymentState`: the canonical shape `Shape_charges_payments_7d05c9c0` (structural identity, T-P2-09-F4). -/
abbrev Record_PaymentState := TsLeanCorpus.Shapes.Shape_charges_payments_7d05c9c0
/-- `PaymentOutcome`: the canonical shape `Shape_tag_chargesIssued_receipt_state_c2834ea0` (structural identity, T-P2-09-F4). -/
abbrev Record_PaymentOutcome := TsLeanCorpus.Shapes.Shape_tag_chargesIssued_receipt_state_c2834ea0
/-- `GatewayResult`: the canonical shape `Shape_authCode_bdf0ab41` (structural identity, T-P2-09-F4). -/
abbrev Record_GatewayResult := TsLeanCorpus.Shapes.Shape_authCode_bdf0ab41
/-- `GatewayService`: the canonical shape `Shape_charge_7d8469bd` (structural identity, T-P2-09-F4). -/
abbrev Record_GatewayService := TsLeanCorpus.Shapes.Shape_charge_7d8469bd
/-- `ServicesGateway-2f4efb4dc8c1`: the canonical shape `Shape_Gateway_725416f6` (structural identity, T-P2-09-F4). -/
abbrev Record_ServicesGatewayᵤ002D2f4efb4dc8c1 := TsLeanCorpus.Shapes.Shape_Gateway_725416f6
end TsLeanCorpus.Apps.PaymentPort

namespace TsLeanCorpus.Apps.PaymentPort.Codec
  -- codecs of apps/payment-port.ts's records and unions (T-VAL-05) — do not edit
  -- no codec for GatewayService: field charge: a function value cannot cross the oracle boundary
  -- no codec for ServicesGateway-2f4efb4dc8c1: field Gateway: type GatewayService has no codec: field charge: a function value cannot cross the oracle boundary
  /-- `Charge` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Charge (x : TsLeanCorpus.Apps.PaymentPort.Record_Charge) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("paymentId", TsLean.Oracle.encStr x.paymentId)] ++ [("receipt", TsLean.Oracle.encStr x.receipt)])
  /-- `{rec}` → `Charge`: declared fields only, required fields present. -/
  def dec_Record_Charge (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentPort.Record_Charge := do
    let fields ← TsLean.Oracle.recFields ["paymentId", "receipt"] v
    let f0 ← TsLean.Oracle.reqField fields "paymentId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "receipt" TsLean.Oracle.decStr
    pure ({ paymentId := f0, receipt := f1 } : TsLeanCorpus.Apps.PaymentPort.Record_Charge)
  /-- `PaymentState` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_PaymentState (x : TsLeanCorpus.Apps.PaymentPort.Record_PaymentState) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("charges", (TsLean.Oracle.encList TsLeanCorpus.Apps.PaymentPort.Codec.enc_Record_Charge) x.charges)] ++ [("payments", (TsLean.Oracle.encList TsLeanCorpus.Apps.PaymentPort.Codec.enc_Record_Charge) x.payments)])
  /-- `{rec}` → `PaymentState`: declared fields only, required fields present. -/
  def dec_Record_PaymentState (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentPort.Record_PaymentState := do
    let fields ← TsLean.Oracle.recFields ["charges", "payments"] v
    let f0 ← TsLean.Oracle.reqField fields "charges" (TsLean.Oracle.decList TsLeanCorpus.Apps.PaymentPort.Codec.dec_Record_Charge)
    let f1 ← TsLean.Oracle.reqField fields "payments" (TsLean.Oracle.decList TsLeanCorpus.Apps.PaymentPort.Codec.dec_Record_Charge)
    pure ({ charges := f0, payments := f1 } : TsLeanCorpus.Apps.PaymentPort.Record_PaymentState)
  /-- `PaymentOutcome` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_PaymentOutcome (x : TsLeanCorpus.Apps.PaymentPort.Record_PaymentOutcome) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("state", TsLeanCorpus.Apps.PaymentPort.Codec.enc_Record_PaymentState x.state)] ++ [("receipt", TsLean.Oracle.encStr x.receipt)] ++ [("chargesIssued", TsLean.Oracle.encNum x.chargesIssued)])
  /-- `{rec}` → `PaymentOutcome`: declared fields only, required fields present. -/
  def dec_Record_PaymentOutcome (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentPort.Record_PaymentOutcome := do
    let fields ← TsLean.Oracle.recFields ["_tag", "state", "receipt", "chargesIssued"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "state" TsLeanCorpus.Apps.PaymentPort.Codec.dec_Record_PaymentState
    let f2 ← TsLean.Oracle.reqField fields "receipt" TsLean.Oracle.decStr
    let f3 ← TsLean.Oracle.reqField fields "chargesIssued" TsLean.Oracle.decNum
    pure ({ _tag := f0, state := f1, receipt := f2, chargesIssued := f3 } : TsLeanCorpus.Apps.PaymentPort.Record_PaymentOutcome)
  /-- `GatewayResult` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_GatewayResult (x : TsLeanCorpus.Apps.PaymentPort.Record_GatewayResult) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("authCode", TsLean.Oracle.encStr x.authCode)])
  /-- `{rec}` → `GatewayResult`: declared fields only, required fields present. -/
  def dec_Record_GatewayResult (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentPort.Record_GatewayResult := do
    let fields ← TsLean.Oracle.recFields ["authCode"] v
    let f0 ← TsLean.Oracle.reqField fields "authCode" TsLean.Oracle.decStr
    pure ({ authCode := f0 } : TsLeanCorpus.Apps.PaymentPort.Record_GatewayResult)
end TsLeanCorpus.Apps.PaymentPort.Codec

namespace TsLeanCorpus.Apps.PaymentPort
-- generated from apps/payment-port.ts — do not edit
def findReceipt {ε : Type} (state : TsLeanCorpus.Apps.PaymentPort.Record_PaymentState) (paymentId : TsLean.JsString) : TsLean.JsResult ε (Option TsLean.JsString) :=
  do
    let findM_1 ← TsLean.Array.findM (fun (p : TsLeanCorpus.Apps.PaymentPort.Record_Charge) => do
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
