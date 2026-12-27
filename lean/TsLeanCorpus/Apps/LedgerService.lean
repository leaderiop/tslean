import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.LedgerService
-- generated from apps/ledger-service.ts — do not edit
/-- `EnumInsufficientFundsInvalidAmount`: a union of string literals (InsufficientFunds | InvalidAmount). -/
abbrev Enum_EnumInsufficientFundsInvalidAmount := TsLean.JsString
/-- `Account`: the canonical shape `Shape_account_balance_1104bf93` (structural identity, T-P2-09-F4). -/
abbrev Record_Account := TsLeanCorpus.Shapes.Shape_account_balance_1104bf93
/-- `EnumFailedTransferred`: a union of string literals (Failed | Transferred). -/
abbrev Enum_EnumFailedTransferred := TsLean.JsString
/-- `TransferOutcome`: the canonical shape `Shape_tag_accounts_error_079954d2` (structural identity, T-P2-09-F4). -/
abbrev Record_TransferOutcome := TsLeanCorpus.Shapes.Shape_tag_accounts_error_079954d2
/-- `RecordFailed-4b8f0081922d`: the canonical shape `Shape_accounts_error_2e7057a5` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFailedᵤ002D4b8f0081922d := TsLeanCorpus.Shapes.Shape_accounts_error_2e7057a5
/-- `RecordTransferred-4b8f0081922d`: the canonical shape `Shape_accounts_error_2e7057a5` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordTransferredᵤ002D4b8f0081922d := TsLeanCorpus.Shapes.Shape_accounts_error_2e7057a5
/-- `UnionFailedTransferred-340a6276913a`: the canonical shape `Union_Failed_Transferred_0a79217e` (structural identity, T-P6-295). -/
abbrev Union_UnionFailedTransferredᵤ002D340a6276913a := TsLeanCorpus.Shapes.Union_Failed_Transferred_0a79217e
namespace Union_UnionFailedTransferredᵤ002D340a6276913a
export TsLeanCorpus.Shapes.Union_Failed_Transferred_0a79217e (Failed Transferred tsTag tsAs_Failed tsAs_Transferred)
end Union_UnionFailedTransferredᵤ002D340a6276913a
end TsLeanCorpus.Apps.LedgerService

namespace TsLeanCorpus.Apps.LedgerService.Codec
  -- codecs of apps/ledger-service.ts's records and unions (T-VAL-05) — do not edit
  /-- `Account` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_Account (x : TsLeanCorpus.Apps.LedgerService.Record_Account) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("account", TsLean.Oracle.encStr x.account)] ++ [("balance", TsLean.Oracle.encNum x.balance)])
  /-- `{rec}` → `Account`: declared fields only, required fields present. -/
  def dec_Record_Account (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.LedgerService.Record_Account := do
    let fields ← TsLean.Oracle.recFields ["account", "balance"] v
    let f0 ← TsLean.Oracle.reqField fields "account" TsLean.Oracle.decStr
    let f1 ← TsLean.Oracle.reqField fields "balance" TsLean.Oracle.decNum
    pure ({ account := f0, balance := f1 } : TsLeanCorpus.Apps.LedgerService.Record_Account)
  /-- `TransferOutcome` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_TransferOutcome (x : TsLeanCorpus.Apps.LedgerService.Record_TransferOutcome) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr x._tag)] ++ [("accounts", (TsLean.Oracle.encList TsLeanCorpus.Apps.LedgerService.Codec.enc_Record_Account) x.accounts)] ++ [("error", TsLean.Oracle.encStr x.error)])
  /-- `{rec}` → `TransferOutcome`: declared fields only, required fields present. -/
  def dec_Record_TransferOutcome (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.LedgerService.Record_TransferOutcome := do
    let fields ← TsLean.Oracle.recFields ["_tag", "accounts", "error"] v
    let f0 ← TsLean.Oracle.reqField fields "_tag" (TsLean.Oracle.decEnum ["Failed", "Transferred"])
    let f1 ← TsLean.Oracle.reqField fields "accounts" (TsLean.Oracle.decList TsLeanCorpus.Apps.LedgerService.Codec.dec_Record_Account)
    let f2 ← TsLean.Oracle.reqField fields "error" TsLean.Oracle.decStr
    pure ({ _tag := f0, accounts := f1, error := f2 } : TsLeanCorpus.Apps.LedgerService.Record_TransferOutcome)
  /-- `RecordFailed-4b8f0081922d` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordFailedᵤ002D4b8f0081922d (x : TsLeanCorpus.Apps.LedgerService.Record_RecordFailedᵤ002D4b8f0081922d) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("accounts", (TsLean.Oracle.encList TsLeanCorpus.Apps.LedgerService.Codec.enc_Record_Account) x.accounts)] ++ [("error", TsLean.Oracle.encStr x.error)])
  /-- `{rec}` → `RecordFailed-4b8f0081922d`: declared fields only, required fields present. -/
  def dec_Record_RecordFailedᵤ002D4b8f0081922d (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.LedgerService.Record_RecordFailedᵤ002D4b8f0081922d := do
    let fields ← TsLean.Oracle.recFields ["accounts", "error"] v
    let f0 ← TsLean.Oracle.reqField fields "accounts" (TsLean.Oracle.decList TsLeanCorpus.Apps.LedgerService.Codec.dec_Record_Account)
    let f1 ← TsLean.Oracle.reqField fields "error" TsLean.Oracle.decStr
    pure ({ accounts := f0, error := f1 } : TsLeanCorpus.Apps.LedgerService.Record_RecordFailedᵤ002D4b8f0081922d)
  /-- `RecordFailed-4b8f0081922d` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_RecordFailedᵤ002D4b8f0081922d (x : TsLeanCorpus.Apps.LedgerService.Record_RecordFailedᵤ002D4b8f0081922d) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Failed"))] ++ [("accounts", (TsLean.Oracle.encList TsLeanCorpus.Apps.LedgerService.Codec.enc_Record_Account) x.accounts)] ++ [("error", TsLean.Oracle.encStr x.error)])
  /-- `RecordTransferred-4b8f0081922d` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/
  def enc_Record_RecordTransferredᵤ002D4b8f0081922d (x : TsLeanCorpus.Apps.LedgerService.Record_RecordTransferredᵤ002D4b8f0081922d) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("accounts", (TsLean.Oracle.encList TsLeanCorpus.Apps.LedgerService.Codec.enc_Record_Account) x.accounts)] ++ [("error", TsLean.Oracle.encStr x.error)])
  /-- `{rec}` → `RecordTransferred-4b8f0081922d`: declared fields only, required fields present. -/
  def dec_Record_RecordTransferredᵤ002D4b8f0081922d (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.LedgerService.Record_RecordTransferredᵤ002D4b8f0081922d := do
    let fields ← TsLean.Oracle.recFields ["accounts", "error"] v
    let f0 ← TsLean.Oracle.reqField fields "accounts" (TsLean.Oracle.decList TsLeanCorpus.Apps.LedgerService.Codec.dec_Record_Account)
    let f1 ← TsLean.Oracle.reqField fields "error" TsLean.Oracle.decStr
    pure ({ accounts := f0, error := f1 } : TsLeanCorpus.Apps.LedgerService.Record_RecordTransferredᵤ002D4b8f0081922d)
  /-- `RecordTransferred-4b8f0081922d` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/
  def encS_Record_RecordTransferredᵤ002D4b8f0081922d (x : TsLeanCorpus.Apps.LedgerService.Record_RecordTransferredᵤ002D4b8f0081922d) : TsLean.TslValue :=
    TsLean.TslValue.recV ([("_tag", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "Transferred"))] ++ [("accounts", (TsLean.Oracle.encList TsLeanCorpus.Apps.LedgerService.Codec.enc_Record_Account) x.accounts)] ++ [("error", TsLean.Oracle.encStr x.error)])
  /-- `UnionFailedTransferred-340a6276913a` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/
  def enc_Union_UnionFailedTransferredᵤ002D340a6276913a : TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a → TsLean.TslValue
    | .Failed r => TsLean.TslValue.variant "Failed" (TsLeanCorpus.Apps.LedgerService.Codec.enc_Record_RecordFailedᵤ002D4b8f0081922d r)
    | .Transferred r => TsLean.TslValue.variant "Transferred" (TsLeanCorpus.Apps.LedgerService.Codec.enc_Record_RecordTransferredᵤ002D4b8f0081922d r)
  /-- `{variant}` → `UnionFailedTransferred-340a6276913a`: an undeclared tag is malformed. -/
  def dec_Union_UnionFailedTransferredᵤ002D340a6276913a (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a :=
    match v with
    | .variant "Failed" r => TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a.Failed <$> TsLeanCorpus.Apps.LedgerService.Codec.dec_Record_RecordFailedᵤ002D4b8f0081922d r
    | .variant "Transferred" r => TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a.Transferred <$> TsLeanCorpus.Apps.LedgerService.Codec.dec_Record_RecordTransferredᵤ002D4b8f0081922d r
    | v => TsLean.Oracle.malformed "a variant of UnionFailedTransferred-340a6276913a" v
  /-- `UnionFailedTransferred-340a6276913a` → the structural encoding an unguided capture of the value gives: that of the variant's record, its tag included, no `{variant}` wrapper. -/
  def encS_Union_UnionFailedTransferredᵤ002D340a6276913a : TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a → TsLean.TslValue
    | .Failed r => TsLeanCorpus.Apps.LedgerService.Codec.encS_Record_RecordFailedᵤ002D4b8f0081922d r
    | .Transferred r => TsLeanCorpus.Apps.LedgerService.Codec.encS_Record_RecordTransferredᵤ002D4b8f0081922d r
end TsLeanCorpus.Apps.LedgerService.Codec

namespace TsLeanCorpus.Apps.LedgerService
-- generated from apps/ledger-service.ts — do not edit
def applyCredit {ε : Type} (accounts : (List TsLeanCorpus.Apps.LedgerService.Record_Account)) (account : TsLean.JsString) (amount : TsLean.JsNum) : TsLean.JsResult ε (List TsLeanCorpus.Apps.LedgerService.Record_Account) :=
  do
    let findM_1 ← TsLean.Array.findM (fun (a : TsLeanCorpus.Apps.LedgerService.Record_Account) => do
        pure (a.account == account)) accounts
    let hit := findM_1
    if (hit).isNone then
      return (accounts ++ (TsLean.List.ofArray [({ account := account, balance := amount } : TsLeanCorpus.Apps.LedgerService.Record_Account)]))
    let mapM_4 ← TsLean.Array.mapM (fun (a : TsLeanCorpus.Apps.LedgerService.Record_Account) => do
        let cond_3 ← if (a.account == account) then do
            let add_2 ← TsLean.JsNum.add a.balance amount
            pure ({ account := a.account, balance := add_2 } : TsLeanCorpus.Apps.LedgerService.Record_Account)
          else do
            pure a
        pure cond_3) accounts
    return mapM_4
def lookupBalance {ε : Type} (accounts : (List TsLeanCorpus.Apps.LedgerService.Record_Account)) (account : TsLean.JsString) : TsLean.JsResult ε (Option TsLean.JsNum) :=
  do
    let findM_5 ← TsLean.Array.findM (fun (a : TsLeanCorpus.Apps.LedgerService.Record_Account) => do
        pure (a.account == account)) accounts
    let hit := findM_5
    if (hit).isNone then
      return none
    let hit_some_6 ← hit.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    return (some hit_some_6.balance)
def transfer {ε : Type} (accounts : (List TsLeanCorpus.Apps.LedgerService.Record_Account)) («from» : TsLean.JsString) (to : TsLean.JsString) (amount : TsLean.JsNum) : TsLean.JsResult ε (TsLean.Lib.Effect.EffM Unit _root_.Empty TsLeanCorpus.Apps.LedgerService.Record_TransferOutcome) :=
  do
    return (TsLean.Lib.Effect.mapM (fun x => (match x with | TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a.Failed v => (let x := v; ({ _tag := (TsLean.JsString.ofUtf16 "Failed"), accounts := x.accounts, error := x.error } : TsLeanCorpus.Apps.LedgerService.Record_TransferOutcome)) | TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a.Transferred v => (let x := v; ({ _tag := (TsLean.JsString.ofUtf16 "Transferred"), accounts := x.accounts, error := x.error } : TsLeanCorpus.Apps.LedgerService.Record_TransferOutcome)))) ((fun (_ : Unit) => do
        let le_8 ← TsLean.JsNum.le amount (TsLean.JsNum.int 0)
        if le_8 then
          return (TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a.Failed ({ accounts := accounts, error := (TsLean.JsString.ofUtf16 "InvalidAmount") } : TsLeanCorpus.Apps.LedgerService.Record_RecordFailedᵤ002D4b8f0081922d))
        let lookupBalance_9 ← TsLeanCorpus.Apps.LedgerService.lookupBalance accounts «from»
        let source := lookupBalance_9
        if (source).isNone then
          return (TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a.Failed ({ accounts := accounts, error := (TsLean.JsString.ofUtf16 "InsufficientFunds") } : TsLeanCorpus.Apps.LedgerService.Record_RecordFailedᵤ002D4b8f0081922d))
        let source_some_10 ← source.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let lt_11 ← TsLean.JsNum.lt source_some_10 amount
        if lt_11 then
          return (TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a.Failed ({ accounts := accounts, error := (TsLean.JsString.ofUtf16 "InsufficientFunds") } : TsLeanCorpus.Apps.LedgerService.Record_RecordFailedᵤ002D4b8f0081922d))
        let mapM_14 ← TsLean.Array.mapM (fun (a : TsLeanCorpus.Apps.LedgerService.Record_Account) => do
            let cond_13 ← if (a.account == «from») then do
                let sub_12 ← TsLean.JsNum.sub a.balance amount
                pure ({ account := a.account, balance := sub_12 } : TsLeanCorpus.Apps.LedgerService.Record_Account)
              else do
                pure a
            pure cond_13) accounts
        let debited := mapM_14
        let applyCredit_15 ← TsLeanCorpus.Apps.LedgerService.applyCredit debited to amount
        let credited := applyCredit_15
        return (TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a.Transferred ({ accounts := credited, error := (TsLean.JsString.ofUtf16 "") } : TsLeanCorpus.Apps.LedgerService.Record_RecordTransferredᵤ002D4b8f0081922d))) : TsLean.Lib.Effect.EffM Unit _root_.Empty TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferredᵤ002D340a6276913a))
end TsLeanCorpus.Apps.LedgerService

namespace TsLeanCorpus.Apps.LedgerService
-- extern signatures for apps/ledger-service.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.LedgerService
