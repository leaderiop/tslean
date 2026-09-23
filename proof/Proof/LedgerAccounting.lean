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

open EL.LedgerService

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

theorem count_of_find_none (l : List Account) (n : String)
    (h : (l.find? (fun a => decide (a.account = n))) = none) :
    countName l n = 0 := by
  induction l with
  | nil => rfl
  | cons a as ih =>
    rw [List.find?_cons] at h
    by_cases hp : a.account = n
    · simp [hp] at h
    · have h2 : (as.find? (fun a => decide (a.account = n))) = none := by
        simpa [hp] using h
      simp [countName, hp, ih h2]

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
    totalBalance (creditAccount l to_ amount)
      = totalBalance l + amount * countName (creditAccount l to_ amount) to_ := by
  simp only [creditAccount]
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
