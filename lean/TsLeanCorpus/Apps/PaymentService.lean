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
/-- `RecordCharged-9d33eab881fa`: the canonical shape `Shape_chargesIssued_receipt_state_f12a4877` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordChargedᵤ002D9d33eab881fa := TsLeanCorpus.Shapes.Shape_chargesIssued_receipt_state_f12a4877
/-- `RecordStored-9d33eab881fa`: the canonical shape `Shape_chargesIssued_receipt_state_f12a4877` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordStoredᵤ002D9d33eab881fa := TsLeanCorpus.Shapes.Shape_chargesIssued_receipt_state_f12a4877
/-- `UnionChargedStored-c3947ec4757a`: the canonical shape `Union_Charged_Stored_36008826` (structural identity, T-P6-295). -/
abbrev Union_UnionChargedStoredᵤ002Dc3947ec4757a := TsLeanCorpus.Shapes.Union_Charged_Stored_36008826
namespace Union_UnionChargedStoredᵤ002Dc3947ec4757a
export TsLeanCorpus.Shapes.Union_Charged_Stored_36008826 (Charged Stored tsTag tsAs_Charged tsAs_Stored)
end Union_UnionChargedStoredᵤ002Dc3947ec4757a
/-- `RecordPaymentIdReceipt-2462a52e5fc4`: the canonical shape `Shape_paymentId_receipt_42c429e9` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordPaymentIdReceiptᵤ002D2462a52e5fc4 := TsLeanCorpus.Shapes.Shape_paymentId_receipt_42c429e9
end TsLeanCorpus.Apps.PaymentService

namespace TsLeanCorpus.Apps.PaymentService.Codec
  -- codecs of apps/payment-service.ts's records and unions (T-VAL-05) — do not edit
  /-- `Charge` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Charge (x : TsLeanCorpus.Apps.PaymentService.Record_Charge) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("paymentId", TsLean.Oracle.encStr x.paymentId)] ++ [("receipt", TsLean.Oracle.encStr x.receipt)])
  /-- `{rec}` → `Charge`: declared fields only, required fields present. -/
  def dec_Record_Charge (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentService.Record_Charge := do
    let fields ← TsLean.Oracle.recFields ["paymentId", "receipt"] v
    let f0 ← TsLean.Oracle.reqField fields "paymentId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "receipt" TsLean.Oracle.decStr
    pure ({ paymentId := f0, receipt := f1 } : TsLeanCorpus.Apps.PaymentService.Record_Charge)
  /-- `PaymentRecord` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_PaymentRecord (x : TsLeanCorpus.Apps.PaymentService.Record_PaymentRecord) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("paymentId", TsLean.Oracle.encStr x.paymentId)] ++ [("receipt", TsLean.Oracle.encStr x.receipt)])
  /-- `{rec}` → `PaymentRecord`: declared fields only, required fields present. -/
  def dec_Record_PaymentRecord (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentService.Record_PaymentRecord := do
    let fields ← TsLean.Oracle.recFields ["paymentId", "receipt"] v
    let f0 ← TsLean.Oracle.reqField fields "paymentId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "receipt" TsLean.Oracle.decStr
    pure ({ paymentId := f0, receipt := f1 } : TsLeanCorpus.Apps.PaymentService.Record_PaymentRecord)
  /-- `PaymentState` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_PaymentState (x : TsLeanCorpus.Apps.PaymentService.Record_PaymentState) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("charges", (TsLean.Oracle.encList TsLeanCorpus.Apps.PaymentService.Codec.enc_Record_Charge) x.charges)] ++ [("payments", (TsLean.Oracle.encList TsLeanCorpus.Apps.PaymentService.Codec.enc_Record_PaymentRecord) x.payments)])
  /-- `{rec}` → `PaymentState`: declared fields only, required fields present. -/
  def dec_Record_PaymentState (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentService.Record_PaymentState := do
    let fields ← TsLean.Oracle.recFields ["charges", "payments"] v
    let f0 ← TsLean.Oracle.reqField fields "charges" (TsLean.Oracle.decList TsLeanCorpus.Apps.PaymentService.Codec.dec_Record_Charge)
    let f1 ← TsLean.Oracle.reqField fields "payments" (TsLean.Oracle.decList TsLeanCorpus.Apps.PaymentService.Codec.dec_Record_PaymentRecord)
    pure ({ charges := f0, payments := f1 } : TsLeanCorpus.Apps.PaymentService.Record_PaymentState)
  /-- `PaymentOutcome` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_PaymentOutcome (x : TsLeanCorpus.Apps.PaymentService.Record_PaymentOutcome) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("state", TsLeanCorpus.Apps.PaymentService.Codec.enc_Record_PaymentState x.state)] ++ [("receipt", TsLean.Oracle.encStr x.receipt)] ++ [("chargesIssued", TsLean.Oracle.encNum x.chargesIssued)])
  /-- `{rec}` → `PaymentOutcome`: declared fields only, required fields present. -/
  def dec_Record_PaymentOutcome (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentService.Record_PaymentOutcome := do
    let fields ← TsLean.Oracle.recFields ["_tag", "state", "receipt", "chargesIssued"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decEnum ["Charged", "Stored"])
    let f1 ← TsLean.Oracle.reqField fields "state" TsLeanCorpus.Apps.PaymentService.Codec.dec_Record_PaymentState
    let f2 ← TsLean.Oracle.reqField fields "receipt" TsLean.Oracle.decStr
    let f3 ← TsLean.Oracle.reqField fields "chargesIssued" TsLean.Oracle.decNum
    pure ({ _tag := f0, state := f1, receipt := f2, chargesIssued := f3 } : TsLeanCorpus.Apps.PaymentService.Record_PaymentOutcome)
  /-- `RecordCharged-9d33eab881fa` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordChargedᵤ002D9d33eab881fa (x : TsLeanCorpus.Apps.PaymentService.Record_RecordChargedᵤ002D9d33eab881fa) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("state", TsLeanCorpus.Apps.PaymentService.Codec.enc_Record_PaymentState x.state)] ++ [("receipt", TsLean.Oracle.encStr x.receipt)] ++ [("chargesIssued", TsLean.Oracle.encNum x.chargesIssued)])
  /-- `{rec}` → `RecordCharged-9d33eab881fa`: declared fields only, required fields present. -/
  def dec_Record_RecordChargedᵤ002D9d33eab881fa (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentService.Record_RecordChargedᵤ002D9d33eab881fa := do
    let fields ← TsLean.Oracle.recFields ["state", "receipt", "chargesIssued"] v
    let f0 ← TsLean.Oracle.reqField fields "state" TsLeanCorpus.Apps.PaymentService.Codec.dec_Record_PaymentState
    let f1 ← TsLean.Oracle.reqField fields "receipt" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.reqField fields "chargesIssued" TsLean.Oracle.decNum
    pure ({ state := f0, receipt := f1, chargesIssued := f2 } : TsLeanCorpus.Apps.PaymentService.Record_RecordChargedᵤ002D9d33eab881fa)
  /-- `RecordCharged-9d33eab881fa` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_RecordChargedᵤ002D9d33eab881fa (x : TsLeanCorpus.Apps.PaymentService.Record_RecordChargedᵤ002D9d33eab881fa) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Charged"))] ++ [("state", TsLeanCorpus.Apps.PaymentService.Codec.enc_Record_PaymentState x.state)] ++ [("receipt", TsLean.Oracle.encStr x.receipt)] ++ [("chargesIssued", TsLean.Oracle.encNum x.chargesIssued)])
  /-- `RecordStored-9d33eab881fa` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordStoredᵤ002D9d33eab881fa (x : TsLeanCorpus.Apps.PaymentService.Record_RecordStoredᵤ002D9d33eab881fa) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("state", TsLeanCorpus.Apps.PaymentService.Codec.enc_Record_PaymentState x.state)] ++ [("receipt", TsLean.Oracle.encStr x.receipt)] ++ [("chargesIssued", TsLean.Oracle.encNum x.chargesIssued)])
  /-- `{rec}` → `RecordStored-9d33eab881fa`: declared fields only, required fields present. -/
  def dec_Record_RecordStoredᵤ002D9d33eab881fa (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentService.Record_RecordStoredᵤ002D9d33eab881fa := do
    let fields ← TsLean.Oracle.recFields ["state", "receipt", "chargesIssued"] v
    let f0 ← TsLean.Oracle.reqField fields "state" TsLeanCorpus.Apps.PaymentService.Codec.dec_Record_PaymentState
    let f1 ← TsLean.Oracle.reqField fields "receipt" TsLean.Oracle.decStr
    let f2 ← TsLean.Oracle.reqField fields "chargesIssued" TsLean.Oracle.decNum
    pure ({ state := f0, receipt := f1, chargesIssued := f2 } : TsLeanCorpus.Apps.PaymentService.Record_RecordStoredᵤ002D9d33eab881fa)
  /-- `RecordStored-9d33eab881fa` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_RecordStoredᵤ002D9d33eab881fa (x : TsLeanCorpus.Apps.PaymentService.Record_RecordStoredᵤ002D9d33eab881fa) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Stored"))] ++ [("state", TsLeanCorpus.Apps.PaymentService.Codec.enc_Record_PaymentState x.state)] ++ [("receipt", TsLean.Oracle.encStr x.receipt)] ++ [("chargesIssued", TsLean.Oracle.encNum x.chargesIssued)])
  /-- `UnionChargedStored-c3947ec4757a` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/
  def enc_Union_UnionChargedStoredᵤ002Dc3947ec4757a : TsLeanCorpus.Apps.PaymentService.Union_UnionChargedStoredᵤ002Dc3947ec4757a → TsLean.TslValue
    | .Charged r => TsLean.TslValue.variant "Charged" (TsLeanCorpus.Apps.PaymentService.Codec.enc_Record_RecordChargedᵤ002D9d33eab881fa r)
    | .Stored r => TsLean.TslValue.variant "Stored" (TsLeanCorpus.Apps.PaymentService.Codec.enc_Record_RecordStoredᵤ002D9d33eab881fa r)
  /-- `{variant}` → `UnionChargedStored-c3947ec4757a`: an undeclared tag is malformed. -/
  def dec_Union_UnionChargedStoredᵤ002Dc3947ec4757a (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentService.Union_UnionChargedStoredᵤ002Dc3947ec4757a :=
    match v with
    | .variant "Charged" r => TsLeanCorpus.Apps.PaymentService.Union_UnionChargedStoredᵤ002Dc3947ec4757a.Charged <$> TsLeanCorpus.Apps.PaymentService.Codec.dec_Record_RecordChargedᵤ002D9d33eab881fa r
    | .variant "Stored" r => TsLeanCorpus.Apps.PaymentService.Union_UnionChargedStoredᵤ002Dc3947ec4757a.Stored <$> TsLeanCorpus.Apps.PaymentService.Codec.dec_Record_RecordStoredᵤ002D9d33eab881fa r
    | v => TsLean.Oracle.malformed "a variant of UnionChargedStored-c3947ec4757a" v
  /-- `UnionChargedStored-c3947ec4757a` → the structural encoding an unguided capture of the value gives: that of the variant's record, its tag included, no `{variant}` wrapper. -/
  def encS_Union_UnionChargedStoredᵤ002Dc3947ec4757a : TsLeanCorpus.Apps.PaymentService.Union_UnionChargedStoredᵤ002Dc3947ec4757a → TsLean.TslValue
    | .Charged r => TsLeanCorpus.Apps.PaymentService.Codec.encS_Record_RecordChargedᵤ002D9d33eab881fa r
    | .Stored r => TsLeanCorpus.Apps.PaymentService.Codec.encS_Record_RecordStoredᵤ002D9d33eab881fa r
  /-- `RecordPaymentIdReceipt-2462a52e5fc4` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordPaymentIdReceiptᵤ002D2462a52e5fc4 (x : TsLeanCorpus.Apps.PaymentService.Record_RecordPaymentIdReceiptᵤ002D2462a52e5fc4) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("paymentId", TsLean.Oracle.encStr x.paymentId)] ++ [("receipt", TsLean.Oracle.encStr x.receipt)])
  /-- `{rec}` → `RecordPaymentIdReceipt-2462a52e5fc4`: declared fields only, required fields present. -/
  def dec_Record_RecordPaymentIdReceiptᵤ002D2462a52e5fc4 (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.PaymentService.Record_RecordPaymentIdReceiptᵤ002D2462a52e5fc4 := do
    let fields ← TsLean.Oracle.recFields ["paymentId", "receipt"] v
    let f0 ← TsLean.Oracle.reqField fields "paymentId" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "receipt" TsLean.Oracle.decStr
    pure ({ paymentId := f0, receipt := f1 } : TsLeanCorpus.Apps.PaymentService.Record_RecordPaymentIdReceiptᵤ002D2462a52e5fc4)
end TsLeanCorpus.Apps.PaymentService.Codec

namespace TsLeanCorpus.Apps.PaymentService
-- generated from apps/payment-service.ts — do not edit
def initialPaymentState : TsLeanCorpus.Apps.PaymentService.Record_PaymentState := ({ charges := (TsLean.List.ofArray [] : (List TsLeanCorpus.Apps.PaymentService.Record_Charge)), payments := (TsLean.List.ofArray [] : (List TsLeanCorpus.Apps.PaymentService.Record_PaymentRecord)) } : TsLeanCorpus.Apps.PaymentService.Record_PaymentState)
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
def processPayment {ε : Type} (state : TsLeanCorpus.Apps.PaymentService.Record_PaymentState) (paymentId : TsLean.JsString) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit _root_.Empty TsLeanCorpus.Apps.PaymentService.Record_PaymentOutcome) :=
  do
    return (TsLean.Lib.Effect.mapM (fun x => (match x with | TsLeanCorpus.Apps.PaymentService.Union_UnionChargedStoredᵤ002Dc3947ec4757a.Charged v => (let x := v; ({ _tag := (TsLean.JsString.ofUtf16 "Charged"), state := x.state, receipt := x.receipt, chargesIssued := x.chargesIssued } : TsLeanCorpus.Apps.PaymentService.Record_PaymentOutcome)) | TsLeanCorpus.Apps.PaymentService.Union_UnionChargedStoredᵤ002Dc3947ec4757a.Stored v => (let x := v; ({ _tag := (TsLean.JsString.ofUtf16 "Stored"), state := x.state, receipt := x.receipt, chargesIssued := x.chargesIssued } : TsLeanCorpus.Apps.PaymentService.Record_PaymentOutcome)))) ((fun (_ : Unit) => do
        let findReceipt_5 ← TsLeanCorpus.Apps.PaymentService.findReceipt state paymentId
        let existing := findReceipt_5
        if (!(existing).isNone) then
          let existing_some_6 ← existing.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          return (TsLeanCorpus.Apps.PaymentService.Union_UnionChargedStoredᵤ002Dc3947ec4757a.Stored ({ state := state, receipt := existing_some_6, chargesIssued := (TsLean.JsNum.int 0) } : TsLeanCorpus.Apps.PaymentService.Record_RecordStoredᵤ002D9d33eab881fa))
        let add_7 ← TsLean.JsNum.add (TsLean.Array.length state.charges) (TsLean.JsNum.int 1)
        let makeReceipt_8 ← TsLeanCorpus.Apps.PaymentService.makeReceipt add_7
        let receipt := makeReceipt_8
        let nextState := ({ charges := (state.charges ++ (TsLean.List.ofArray [({ paymentId := paymentId, receipt := receipt } : TsLeanCorpus.Apps.PaymentService.Record_RecordPaymentIdReceiptᵤ002D2462a52e5fc4)])), payments := (state.payments ++ (TsLean.List.ofArray [({ paymentId := paymentId, receipt := receipt } : TsLeanCorpus.Apps.PaymentService.Record_RecordPaymentIdReceiptᵤ002D2462a52e5fc4)])) } : TsLeanCorpus.Apps.PaymentService.Record_PaymentState)
        return (TsLeanCorpus.Apps.PaymentService.Union_UnionChargedStoredᵤ002Dc3947ec4757a.Charged ({ state := nextState, receipt := receipt, chargesIssued := (TsLean.JsNum.int 1) } : TsLeanCorpus.Apps.PaymentService.Record_RecordChargedᵤ002D9d33eab881fa))) : TsLean.Lib.Effect.EffM Unit _root_.Empty TsLeanCorpus.Apps.PaymentService.Union_UnionChargedStoredᵤ002Dc3947ec4757a))
def withStoredReceipt {ε : Type} (state : TsLeanCorpus.Apps.PaymentService.Record_PaymentState) (paymentId : TsLean.JsString) (receipt : TsLean.JsString) : TsLean.JsResult ε TsLeanCorpus.Apps.PaymentService.Record_PaymentState :=
  do
    return ({ state with payments := (state.payments ++ (TsLean.List.ofArray [({ paymentId := paymentId, receipt := receipt } : TsLeanCorpus.Apps.PaymentService.Record_RecordPaymentIdReceiptᵤ002D2462a52e5fc4)])) } : TsLeanCorpus.Apps.PaymentService.Record_PaymentState)
end TsLeanCorpus.Apps.PaymentService

namespace TsLeanCorpus.Apps.PaymentService
-- extern signatures for apps/payment-service.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.PaymentService
