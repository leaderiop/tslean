import TsLean
import TsLean.Value
import TsLeanCorpus.External

open TsLean

namespace TsLeanCorpus.Apps.LedgerService
-- generated from apps/ledger-service.ts — do not edit
structure Record_RecordAccountBalance where
  account : TsLean.JsString
  balance : TsLean.JsNum
  deriving Repr, BEq
structure Record_Record_tagAccountsError where
  _tag : TsLean.JsString
  accounts : (List Record_RecordAccountBalance)
  error : TsLean.JsString
  deriving Repr, BEq
/-- `EnumInsufficientFundsInvalidAmount`: a union of string literals (InsufficientFunds | InvalidAmount). -/
abbrev Enum_EnumInsufficientFundsInvalidAmount := TsLean.JsString
structure Record_Account where
  account : TsLean.JsString
  balance : TsLean.JsNum
  deriving Repr, BEq
/-- `EnumFailedTransferred`: a union of string literals (Failed | Transferred). -/
abbrev Enum_EnumFailedTransferred := TsLean.JsString
structure Record_TransferOutcome where
  _tag : Enum_EnumFailedTransferred
  accounts : (List Record_Account)
  error : TsLean.JsString
  deriving Repr, BEq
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
