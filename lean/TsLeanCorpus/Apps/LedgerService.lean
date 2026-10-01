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
/-- `RecordFailed`: the canonical shape `Shape_accounts_error_2e7057a5` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordFailed := TsLeanCorpus.Shapes.Shape_accounts_error_2e7057a5
/-- `RecordTransferred`: the canonical shape `Shape_accounts_error_2e7057a5` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordTransferred := TsLeanCorpus.Shapes.Shape_accounts_error_2e7057a5
/-- `UnionFailedTransferred`: tagged union (tag `_tag`), one constructor per variant (T-P0-29). -/
inductive Union_UnionFailedTransferred where
  | Failed (v : TsLeanCorpus.Apps.LedgerService.Record_RecordFailed)
  | Transferred (v : TsLeanCorpus.Apps.LedgerService.Record_RecordTransferred)
def Union_UnionFailedTransferred.tsTag : TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferred → TsLean.JsString
  | .Failed _ => (TsLean.JsString.ofUtf16 "Failed")
  | .Transferred _ => (TsLean.JsString.ofUtf16 "Transferred")
def Union_UnionFailedTransferred.tsAs_Failed : TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferred → Option TsLeanCorpus.Apps.LedgerService.Record_RecordFailed
  | .Failed v => some v
  | _ => none
def Union_UnionFailedTransferred.tsAs_Transferred : TsLeanCorpus.Apps.LedgerService.Union_UnionFailedTransferred → Option TsLeanCorpus.Apps.LedgerService.Record_RecordTransferred
  | .Transferred v => some v
  | _ => none
end TsLeanCorpus.Apps.LedgerService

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
end TsLeanCorpus.Apps.LedgerService

namespace TsLeanCorpus.Apps.LedgerService
-- extern signatures for apps/ledger-service.ts (T-P2-07 regeneration)
end TsLeanCorpus.Apps.LedgerService
