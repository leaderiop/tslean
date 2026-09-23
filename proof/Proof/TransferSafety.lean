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

/-- Two-account ledger shape (the BDD F02 Examples-table shape). -/
def twoLedger (x y : Nat) : List Account :=
  [{ account := "a", balance := x }, { account := "b", balance := y }]

/-- S09-class: a rejected transfer (overdrawn or non-positive) leaves the
two-account ledger structurally unchanged. -/
theorem transfer_two_rejected (x y amount : Nat) (h : x < amount ∨ amount = 0) :
    (transfer (twoLedger x y) "a" "b" amount).accounts = twoLedger x y := by
  unfold transfer twoLedger lookupBalance
  simp only [List.find?_cons, List.find?_nil]
  rcases h with hov | hz
  · have hpos : ¬(amount ≤ 0) := by omega
    simp [hov, hpos]
  · simp [hz]

/-- S09-class: a successful transfer moves exactly `amount` — the outcome is
the twoLedger with the balances shifted. -/
theorem transfer_two_success (x y amount : Nat) (h1 : 0 < amount) (h2 : amount ≤ x) :
    (transfer (twoLedger x y) "a" "b" amount).accounts
      = twoLedger (x - amount) (y + amount) := by
  unfold transfer twoLedger lookupBalance creditAccount
  simp only [List.find?_cons, List.find?_nil, List.map_cons, List.map_nil,
    List.cons_append, List.nil_append]
  have hpos : ¬(amount ≤ 0) := by omega
  have hge : ¬(x < amount) := by omega
  simp [hpos, hge]

/-- S09: sequences of a→b transfers thread the state list; conservation is
stated at the total level for the twoLedger start shape. -/
def runTransfers (accounts : List Account) : List Nat → List Account
  | [] => accounts
  | amt :: rest => runTransfers (transfer accounts "a" "b" amt).accounts rest

/-- S09: total balance is conserved across ANY sequence of a→b transfers on
the two-account ledger — overdrawn attempts are structural no-ops, valid ones
move exactly amount. Universal over starting balances and every amount. -/
theorem runTransfers_conserves_total (x y : Nat) (amounts : List Nat) :
    totalBalance (runTransfers (twoLedger x y) amounts) = x + y := by
  induction amounts generalizing x y with
  | nil => simp [runTransfers, twoLedger, totalBalance]
  | cons amt rest ih =>
    simp only [runTransfers]
    by_cases h0 : amt = 0
    · rw [transfer_two_rejected x y amt (Or.inr h0)]
      exact ih x y
    · by_cases hb : x < amt
      · rw [transfer_two_rejected x y amt (Or.inl hb)]
        exact ih x y
      · rw [transfer_two_success x y amt (by omega) (by omega)]
        rw [ih (x - amt) (y + amt)]
        omega

#print axioms transfer_two_rejected
#print axioms transfer_two_success
#print axioms runTransfers_conserves_total
