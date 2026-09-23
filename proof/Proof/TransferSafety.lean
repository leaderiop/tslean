/-!
# TransferSafety — proof obligations for REQ-EL-002 (BDD-S08-class)

Hand-authored proofs over the GENERATED model in `proof/EL/Generated/LedgerService.lean`.
Checked unit = concatenation (Generated ++ this file) — see `effect-lean check`.
S08 shape: a rejected transfer (InvalidAmount on non-positive amounts) leaves every
balance untouched and reports the typed error — for ALL states, not just tested rows.
-/

open EL.LedgerService

theorem reject_invalid_amount_leaves_accounts
    (accounts : List Account) (from_ to : String) :
    (transfer accounts from_ to 0).accounts = accounts
      ∧ (transfer accounts from_ to 0).error = "InvalidAmount" := by
  unfold transfer
  simp

theorem reject_insufficient_funds_on_empty_ledger
    (from_ to : String) (amount : Nat) (h : 0 < amount) :
    (transfer [] from_ to amount).accounts = []
      ∧ (transfer [] from_ to amount).error = "InsufficientFunds" := by
  unfold transfer lookupBalance
  split <;> simp_all [h] <;> omega

#print axioms reject_invalid_amount_leaves_accounts
#print axioms reject_insufficient_funds_on_empty_ledger
