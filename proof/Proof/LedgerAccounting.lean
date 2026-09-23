/-!
# LedgerAccounting — general-n accounting lemmas (conservation building blocks)

Spec-side measures over ANY ledger shape (not just the two-account corpus
shape): `totalBalance` and `countName`. These are the count-based map lemmas
the general conservation theorem composes from (design recorded at
CCR-EL-006; banked here as CCR-EL-009):

- `credit_total`: crediting adds exactly `amount ×` the number of `to`-entries
  AFTER the credit — UNCONDITIONAL, any ledger, any amount. (Appending a fresh
  `to` account adds one entry with balance `amount`; the in-place update adds
  `amount` per existing `to` entry — one statement covers both.)
- `debit_total`: ADDITIVE form — debiting moves exactly `amount ×` the count
  of `from`-entries, given every `from`-entry holds at least `amount` (the
  corpus guard guarantees this for the unique hit; the hypothesis is the
  honest form for general ledgers). Stated additively: every subtraction in
  sight is guarded, so no Nat-truncation pathology.

Checked unit = concatenation (Generated ++ this file) — see `effect-lean check`.
-/

open EL.LedgerService EffectLean

/-- Spec-side measure: total balance over the ledger. -/
def totalBalance : List Account → Nat
  | [] => 0
  | a :: rest => a.balance + totalBalance rest

/-- Spec-side measure: how many entries carry the given account name. -/
def countName : List Account → String → Nat
  | [], _ => 0
  | a :: rest, n => (if a.account = n then 1 else 0) + countName rest n

/-! ### Lemma A — appending one fresh account -/

theorem total_append_single (l : List Account) (n : String) (v : Nat) :
    totalBalance (l ++ [{ account := n, balance := v }]) = totalBalance l + v := by
  induction l with
  | nil => simp [totalBalance]
  | cons a as ih =>
    simp only [List.cons_append, totalBalance, ih]
    omega

theorem count_append_single (l : List Account) (n : String) (v : Nat) :
    countName (l ++ [{ account := n, balance := v }]) n = countName l n + 1 := by
  induction l with
  | nil => simp [countName]
  | cons a as ih =>
    simp only [List.cons_append, countName]
    by_cases hp : a.account = n
    · simp only [hp, ite_true]
      omega
    · simp only [hp, ite_false, Nat.zero_add]
      omega

/-- DP-M05 bridge: the corpus countName is the shared Bool-predicate count. -/
theorem countName_eq_countPred (l : List Account) (n : String) :
    countName l n = EffectLean.countPred l (fun a => decide (a.account = n)) := by
  induction l with
  | nil => rfl
  | cons a as ih => simp [countName, EffectLean.countPred, ih]

theorem count_of_find_none (l : List Account) (n : String)
    (h : (l.find? (fun a => decide (a.account = n))) = none) :
    countName l n = 0 := by
  rw [countName_eq_countPred]
  exact EffectLean.countPred_eq_zero_of_findEq_none l (fun a => decide (a.account = n)) h

theorem count_map_credit (l : List Account) (to_ : String) (amount : Nat) :
    countName (l.map (fun a => if a.account = to_ then { account := a.account, balance := a.balance + amount } else a)) to_
      = countName l to_ := by
  induction l with
  | nil => simp [countName]
  | cons a as ih =>
    simp only [List.map_cons, countName]
    by_cases hp : a.account = to_
    · simp only [hp, ite_true, ih]
    · simp only [hp, ite_false, Nat.zero_add, ih]

/-! ### Lemma C1 — credit accounting, unconditional -/

theorem credit_total (l : List Account) (to_ : String) (amount : Nat) :
    totalBalance (applyCredit l to_ amount)
      = totalBalance l + amount * countName (applyCredit l to_ amount) to_ := by
  simp only [applyCredit]
  split
  · -- `to_` absent: one entry appended, holding exactly `amount`
    rename_i h
    have h' : l.find? (fun a => decide (a.account = to_)) = none := by simpa using h
    rw [total_append_single, count_append_single, count_of_find_none _ _ h']
    simp
  · -- `to_` present: in-place update adds `amount` per matching entry
    rename_i h
    clear h
    induction l with
    | nil => simp [totalBalance, countName]
    | cons a as ih =>
      simp only [List.map_cons, totalBalance, countName]
      by_cases hp : a.account = to_
      · rw [ih]
        simp only [count_map_credit, hp, ite_true, Nat.mul_add, Nat.mul_one]
        omega
      · rw [ih]
        simp only [count_map_credit, hp, ite_false, Nat.zero_add]
        omega

/-! ### Lemma C2 — debit accounting, additive form, under per-entry sufficiency -/

theorem debit_total (l : List Account) (from_ : String) (amount : Nat)
    (h : ∀ a, a ∈ l → a.account = from_ → amount ≤ a.balance) :
    totalBalance (l.map (fun a => if a.account = from_ then { account := a.account, balance := a.balance - amount } else a))
      + amount * countName l from_ = totalBalance l := by
  induction l with
  | nil => simp [totalBalance, countName]
  | cons a as ih =>
    simp only [List.map_cons, totalBalance, countName]
    by_cases hp : a.account = from_
    · have hhead : amount ≤ a.balance := h a (List.Mem.head _) hp
      have htail : ∀ b, b ∈ as → b.account = from_ → amount ≤ b.balance := by
        intro b hb hbn
        exact h b (List.Mem.tail _ hb) hbn
      simp only [hp, ite_true]
      rw [Nat.mul_add, Nat.mul_one]
      have iheq := ih htail
      omega
    · have htail : ∀ b, b ∈ as → b.account = from_ → amount ≤ b.balance := by
        intro b hb hbn
        exact h b (List.Mem.tail _ hb) hbn
      simp only [hp, ite_false, Nat.zero_add]
      have iheq := ih htail
      omega

#print axioms total_append_single
#print axioms count_append_single
#print axioms count_of_find_none
#print axioms count_map_credit
#print axioms credit_total
#print axioms debit_total

/-! ### Credit-count lemmas — the count the conservation identity needs -/

/-- If `to` is present, crediting does not change its entry count. -/
theorem credit_count_present (l : List Account) (to_ : String) (amount : Nat)
    (h : ¬((l.find? (fun a => decide (a.account = to_))).isNone = true)) :
    countName (applyCredit l to_ amount) to_ = countName l to_ := by
  simp only [applyCredit]
  split
  · rename_i hn
    simp [hn] at h
  · rw [count_map_credit]

/-- If `to` is absent, crediting appends exactly one entry — the count becomes 1. -/
theorem credit_count_absent (l : List Account) (to_ : String) (amount : Nat)
    (h : (l.find? (fun a => decide (a.account = to_))).isNone = true) :
    countName (applyCredit l to_ amount) to_ = 1 := by
  simp only [applyCredit]
  split
  · rename_i hn
    have hnone : l.find? (fun a => decide (a.account = to_)) = none := by simpa using hn
    rw [count_append_single, count_of_find_none _ _ hnone]
  · rename_i hn
    rw [hn] at h
    simp at h

/-- The debit map preserves every name count (for ANY queried name — both
branches of the debit conditional keep the entry's name). -/
theorem count_map_debit (l : List Account) (from_ : String) (amount : Nat) (n : String) :
    countName (l.map (fun a => if a.account = from_ then { account := a.account, balance := a.balance - amount } else a)) n
      = countName l n := by
  induction l with
  | nil => simp [countName]
  | cons a as ih =>
    simp only [List.map_cons, countName]
    split <;> by_cases hpn : a.account = n <;> simp [hpn, ih]

/-- A zero count means the name is absent. -/
theorem find_none_of_count_zero (l : List Account) (n : String)
    (h : countName l n = 0) :
    (l.find? (fun a => decide (a.account = n))) = none := by
  induction l with
  | nil => rfl
  | cons a as ih =>
    simp only [countName] at h
    by_cases hp : a.account = n
    · simp [hp] at h
    · simp only [hp, ite_false, Nat.zero_add] at h
      simp [hp, ih h]

/-! ### THE general conservation theorem -/

/-- Full n-account conservation: a SUCCESSFUL transfer conserves the total
balance over ANY ledger whose `from`/`to` names are unique and whose
`from`-entries each hold at least `amount` — the corpus invariants made
explicit. Universal over all reachable states (BDD-S07/S12-class, closed). -/
theorem transfer_conserves_general
    (accounts : List Account) (from_ to : String) (amount : Nat)
    (hsuff : ∀ a, a ∈ accounts → a.account = from_ → amount ≤ a.balance)
    (huniq_from : countName accounts from_ ≤ 1)
    (huniq_to : countName accounts to ≤ 1)
    (hsucc : (transfer accounts from_ to amount)._tag = "Transferred") :
    totalBalance (transfer accounts from_ to amount).accounts = totalBalance accounts := by
  -- The Transferred tag certifies every guard passed:
  have h1 : ¬(amount ≤ 0) := by
    intro hle
    unfold transfer at hsucc
    rw [if_pos hle] at hsucc
    simp at hsucc
  have h2 : ¬((lookupBalance accounts from_).isNone = true) := by
    intro his
    unfold transfer at hsucc
    rw [if_neg h1] at hsucc
    simp only [] at hsucc
    cases hf : lookupBalance accounts from_ with
    | none =>
      rw [hf] at hsucc
      simp at hsucc
    | some b =>
      have hisn : (lookupBalance accounts from_).isNone = false := by
        rw [hf]
        rfl
      rw [hisn] at his
      simp at his
  have h3 : ¬((lookupBalance accounts from_).get! < amount) := by
    intro hlt
    unfold transfer at hsucc
    rw [if_neg h1] at hsucc
    simp only [] at hsucc
    cases hf : lookupBalance accounts from_ with
    | none =>
      rw [hf] at hsucc
      simp at hsucc
    | some b =>
      rw [hf] at hsucc
      by_cases hcmp : b < amount
      · simp [hcmp] at hsucc
      · have hget : (lookupBalance accounts from_).get! = b := by
          rw [hf]
          rfl
        omega
  -- The source exists, so the from-count is exactly 1:
  have hposf : 0 < countName accounts from_ := by
    rcases Nat.eq_zero_or_pos (countName accounts from_) with h0 | h0
    · exfalso
      apply h2
      show (lookupBalance accounts from_).isNone = true
      unfold lookupBalance
      simp [find_none_of_count_zero accounts from_ h0]
    · exact h0
  have hfrom1 : countName accounts from_ = 1 := by omega
  -- Reduce the generated guards; only the success branch survives:
  unfold transfer
  simp only []
  rw [if_neg h1]
  cases hf : lookupBalance accounts from_ with
  | none =>
    unfold transfer at hsucc
    rw [if_neg h1] at hsucc
    rw [hf] at hsucc
  | some b =>
    rw [hf]
    simp only []
    have hget : (lookupBalance accounts from_).get! = b := by
      rw [hf]
      rfl
    rw [hget] at h3
    rw [if_neg h3]
    -- The count identity: credited to-count = from-count, by uniqueness:
    have hd : countName (accounts.map (fun a => if a.account = from_ then { account := a.account, balance := a.balance - amount } else a)) to
        = countName accounts to :=
      count_map_debit accounts from_ amount to
    have hcount : countName (applyCredit (accounts.map (fun a => if a.account = from_ then { account := a.account, balance := a.balance - amount } else a)) to amount) to
        = countName accounts from_ := by
      by_cases hp : ((accounts.map (fun a => if a.account = from_ then { account := a.account, balance := a.balance - amount } else a)).find? (fun a => decide (a.account = to))) = none
      · have hisn : ((accounts.map (fun a => if a.account = from_ then { account := a.account, balance := a.balance - amount } else a)).find? (fun a => decide (a.account = to))).isNone = true := by
          simpa using hp
        rw [credit_count_absent _ _ _ hisn]
        have hzero : countName accounts to = 0 := by
          have h0 := count_of_find_none _ _ hp
          rw [← hd]
          exact h0
        omega
      · have hnotnone : ¬(((accounts.map (fun a => if a.account = from_ then { account := a.account, balance := a.balance - amount } else a)).find? (fun a => decide (a.account = to))).isNone = true) := by
          intro hcon
          apply hp
          simpa using hcon
        rw [credit_count_present _ _ _ hnotnone, hd]
        have hpost : 0 < countName accounts to := by
          rcases Nat.eq_zero_or_pos (countName accounts to) with h0 | h0
          · exfalso
            have hnone := find_none_of_count_zero accounts to h0
            have hd0 : countName (accounts.map (fun a => if a.account = from_ then { account := a.account, balance := a.balance - amount } else a)) to = 0 := by
              rw [hd]
              exact h0
            have hnone2 := find_none_of_count_zero _ _ hd0
            exact hp hnone2
          · exact h0
        omega
    -- Accounting closes the conservation:
    rw [credit_total, hcount, debit_total accounts from_ amount hsuff]

#print axioms transfer_conserves_general
