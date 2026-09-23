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

/-- Spec-side measure: total balance over the ledger. -/
def totalBalance : List Account → Nat
  | [] => 0
  | a :: rest => a.balance + totalBalance rest

/-! S07-class conservation: for the two-account ledger shape (the BDD F02
Examples-table shape), a successful transfer moves exactly `amount` from the
source: the total is ba + bb before and after, for ALL ba, bb, amount with
0 < amount ≤ ba. Universal over balances — not tested rows. -/

theorem transfer_conserves_two_account
    (ba bb amount : Nat) (h1 : 0 < amount) (h2 : amount ≤ ba) :
    totalBalance (transfer [{ account := "a", balance := ba }, { account := "b", balance := bb }] "a" "b" amount).accounts
      = ba + bb := by
  unfold transfer lookupBalance creditAccount totalBalance
  simp only [List.find?_cons, List.find?_nil, List.map_cons, List.map_nil,
    List.cons_append, List.nil_append]
  by_cases h0 : amount = 0
  · exact absurd h0 (by omega)
  · by_cases hb : ba < amount
    · exact absurd hb (by omega)
    · simp [h0, hb, h1, h2, totalBalance]
      omega

#print axioms transfer_conserves_two_account
#print axioms reject_invalid_amount_leaves_accounts
#print axioms reject_insufficient_funds_on_empty_ledger
