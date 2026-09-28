import TsLean
import TsLean.Value
import TsLeanCorpus.External
import TsLeanCorpus.Shapes

open TsLean

namespace TsLeanCorpus.Apps.LedgerService
-- generated from apps/ledger-service.ts — do not edit
/-- `RecordAccountBalance`: the canonical shape `Shape_account_balance_1104bf93` (structural identity, T-P2-09-F4). -/
abbrev Record_RecordAccountBalance := TsLeanCorpus.Shapes.Shape_account_balance_1104bf93
/-- `Record_tagAccountsError`: the canonical shape `Shape_tag_accounts_error_079954d2` (structural identity, T-P2-09-F4). -/
abbrev Record_Record_tagAccountsError := TsLeanCorpus.Shapes.Shape_tag_accounts_error_079954d2
/-- `EnumInsufficientFundsInvalidAmount`: a union of string literals (InsufficientFunds | InvalidAmount). -/
abbrev Enum_EnumInsufficientFundsInvalidAmount := TsLean.JsString
/-- `Account`: the canonical shape `Shape_account_balance_1104bf93` (structural identity, T-P2-09-F4). -/
abbrev Record_Account := TsLeanCorpus.Shapes.Shape_account_balance_1104bf93
/-- `EnumFailedTransferred`: a union of string literals (Failed | Transferred). -/
abbrev Enum_EnumFailedTransferred := TsLean.JsString
/-- `TransferOutcome`: the canonical shape `Shape_tag_accounts_error_079954d2` (structural identity, T-P2-09-F4). -/
abbrev Record_TransferOutcome := TsLeanCorpus.Shapes.Shape_tag_accounts_error_079954d2
end TsLeanCorpus.Apps.LedgerService

namespace TsLeanCorpus.Apps.LedgerService
-- generated from apps/ledger-service.ts — do not edit
def applyCredit (accounts : (List Record_RecordAccountBalance)) (account : TsLean.JsString) (amount : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue (List Record_RecordAccountBalance) :=
  do
    let es_ReadonlyArray_prototype_find_1 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_97d8dff4 accounts (fun (a : Record_RecordAccountBalance) => do
        pure (a.account == account))
    let hit := es_ReadonlyArray_prototype_find_1
    if (hit).isNone then
      return (accounts ++ (TsLean.List.ofArray [({ account := account, balance := amount } : Record_RecordAccountBalance)]))
    let es_ReadonlyArray_prototype_map_4 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_map_9d2cbee3 accounts (fun (a : Record_RecordAccountBalance) => do
        let cond_3 ← if (a.account == account) then do
            let add_2 ← TsLean.JsNum.add a.balance amount
            pure ({ account := a.account, balance := add_2 } : Record_RecordAccountBalance)
          else do
            pure a
        pure cond_3)
    return es_ReadonlyArray_prototype_map_4
def lookupBalance (accounts : (List Record_RecordAccountBalance)) (account : TsLean.JsString) : TsLean.JsResult TsLean.TslValue (Option TsLean.JsNum) :=
  do
    let es_ReadonlyArray_prototype_find_5 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_97d8dff4 accounts (fun (a : Record_RecordAccountBalance) => do
        pure (a.account == account))
    let hit := es_ReadonlyArray_prototype_find_5
    if (hit).isNone then
      return none
    let hit_some_6 ← hit.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    return (some hit_some_6.balance)
end TsLeanCorpus.Apps.LedgerService

namespace TsLeanCorpus.Apps.LedgerService
-- extern signatures for apps/ledger-service.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.map
end TsLeanCorpus.Apps.LedgerService
