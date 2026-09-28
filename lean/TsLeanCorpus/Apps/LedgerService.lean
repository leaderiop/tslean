import TsLean
import TsLean.Value

open TsLean

namespace TsLeanCorpus.Apps.LedgerService
-- generated from apps/ledger-service.ts — do not edit
end TsLeanCorpus.Apps.LedgerService

namespace TsLeanCorpus.Apps.LedgerService
-- generated from apps/ledger-service.ts — do not edit
inductive Thrown_applyCredit where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def applyCredit (accounts : TsLean.Value account : TsLean.Value amount : TsLean.Value) : JsResult Thrown_applyCredit TsLean.Value :=
  do
    let ext_es_ReadonlyArray_prototype_find_1 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun a => (a.account == account))
    let hit ← ext_es_ReadonlyArray_prototype_find_1
    if (hit == «TsLean.es_undefined_value») then
      return «TsLean.List.ofArray» [accounts, «TsLeanCorpus.RecordAccountBalance.mk» amount]
    let ext_es_ReadonlyArray_prototype_map_2 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_map (fun a => ((a.account == account) ↔ «TsLeanCorpus.RecordAccountBalance.mk» a.account «TsLean.Num.add» a.balance amount | a))
    return ext_es_ReadonlyArray_prototype_map_2
inductive Thrown_lookupBalance where
  | thrown (value : TsLean.Value)
  deriving Repr, BEq, Inhabited
def lookupBalance (accounts : TsLean.Value account : TsLean.Value) : JsResult Thrown_lookupBalance TsLean.Value :=
  do
    let ext_es_ReadonlyArray_prototype_find_3 ← TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find (fun a => (a.account == account))
    let hit ← ext_es_ReadonlyArray_prototype_find_3
    if (hit == «TsLean.es_undefined_value») then
      return «TsLean.es_undefined_value»
    return hit.balance
end TsLeanCorpus.Apps.LedgerService

namespace TsLeanCorpus.Apps.LedgerService
-- extern signatures for apps/ledger-service.ts (T-P2-07 regeneration)
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.find
-- extern x:es/ReadonlyArray#prototype.map
end TsLeanCorpus.Apps.LedgerService
