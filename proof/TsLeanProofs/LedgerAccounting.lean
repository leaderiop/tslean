import TsLean
import TsLeanCorpus.Apps.LedgerService

/-!
# LedgerAccounting — general-n accounting over the translated ledger (T-P5-04c)

Port of the legacy `proof/Proof/LedgerAccounting.lean` (CCR-EL-006/009) to the
new pipeline: every statement is about the functions the translator emits for
`fixtures/apps/ledger-service.ts` (`TsLeanCorpus.Apps.LedgerService`), over the
`JsResult` carrier and `JsNum` balances, using only the `TsLean.Spec` facade
lemmas (`pure_inj`, `bind_eq_pure_iff`, `mapM_eq_pure`, `Pw`).

What changed against the legacy proof (report: `.plan/reports/P5-proof-port/T-P5-04c.md`):

* **No `Nat`.** Balances are `JsNum`; the spec-side measure `totalBalance` sums
  them in `Int`, under the precondition `IntBalances` (every balance is an
  integral Number). Safety of every sum and difference is not assumed: the
  model fails `unsafeNumber` outside the safe range, so a *successful* run
  (`= pure o`) already certifies it.
* **The hidden `Nat` dependence is gone.** The legacy `debit_total` needed
  `hsuff` (every `from` entry holds at least `amount`) only because `Nat`
  subtraction truncates at 0; `transfer_conserves_general` carried it as a
  hypothesis for the same reason. Over `Int` the debit identity is
  unconditional, and the general theorem drops `hsuff`. The legacy `Nat` model
  also silently excluded negative balances and negative amounts, which
  TypeScript allows; here they are covered (a non-positive amount is rejected
  by the emitted guard, `TransferSafety.reject_invalid_amount_leaves_accounts`).
* **The uniqueness precondition is necessary, not a proof convenience.** Z3
  found (EV-13a) that duplicate account names break conservation: three
  entries named `"1"` are each debited, the target is credited once.
  `transfer_duplicate_names_break_conservation` replays that witness on the
  emitted `transfer`; with unique `from`/`to` names conservation holds
  (EV-14, `transfer_conserves_general`).
-/

namespace TsLeanProofs.LedgerAccounting

open TsLean TsLean.Spec TsLeanCorpus.Apps.LedgerService

/-- The ledger entry record of `ledger-service.ts` (`interface Account`). -/
abbrev Account := Record_Account

/-- The fault channel of the closed effect `transfer` returns
(`Effect<TransferOutcome>`: no typed error, no services). -/
abbrev Fx := TsLean.Lib.Effect.EffFault Empty

/-- Run the emitted `transfer` to its outcome: evaluate the call, then run the
returned closed effect with the unit services record (EL-COMP-011 §2). -/
def runTransfer (accounts : List Account) (from_ to : JsString) (amount : JsNum) :
    JsResult Fx Record_TransferOutcome :=
  transfer (ε := Fx) accounts from_ to amount >>= fun eff => eff ()

/-! ## Spec-side measures -/

/-- The integer value of an integral Number (`0` for the other rows, which
`IntBalances` excludes). -/
def bal : JsNum → Int
  | .int i => i
  | _ => 0

/-- Spec-side measure: total balance over the ledger, in `Int`. -/
def totalBalance : List Account → Int
  | [] => 0
  | a :: rest => bal a.balance + totalBalance rest

/-- Spec-side measure: how many entries carry the given account name. -/
def countName : List Account → JsString → Nat
  | [], _ => 0
  | a :: rest, n => (if a.account = n then 1 else 0) + countName rest n

/-- The domain precondition: every balance is an integral Number (no `frac`,
`NaN` or infinity), the domain on which `totalBalance` is the JS sum. -/
def IntBalances (l : List Account) : Prop := ∀ a ∈ l, ∃ i, a.balance = .int i

/-- The emitted debit callback of `transfer` (`a.account === from ? { …,
balance: a.balance - amount } : a`), named so the debit lemmas can state it. -/
def debitStep {ε : Type} (from_ : JsString) (amount : JsNum) (a : Account) : JsResult ε Account :=
  if a.account = from_ then TsLeanCorpus.Shapes.Shape_account_balance_1104bf93.mk a.account <$> a.balance.sub amount
  else pure a

/-! ## Carrier helpers -/

theorem failModel_ne_pure {ε α : Type} (e : ModelError) (a : α) :
    (failModel e : JsResult ε α) ≠ pure a := by
  intro h
  have := congrArg run h
  simp [failModel, run] at this

theorem map_eq_pure_iff {ε α β : Type} (f : α → β) (m : JsResult ε α) (b : β) :
    (f <$> m) = pure b ↔ ∃ a, m = pure a ∧ f a = b := by
  rw [map_eq_pure_bind, bind_eq_pure_iff]
  constructor
  · rintro ⟨a, h1, h2⟩; exact ⟨a, h1, pure_inj.1 h2⟩
  · rintro ⟨a, h1, rfl⟩; exact ⟨a, h1, rfl⟩

/-- A JS `i + j` that returned a value returned the exact sum (the unsafe row
is a model failure, never a value). -/
theorem add_int_eq_pure {ε : Type} {i j : Int} {r : JsNum}
    (h : (JsNum.add (.int i) (.int j) : JsResult ε JsNum) = pure r) : r = .int (i + j) := by
  simp only [JsNum.add] at h
  split at h
  · exact (pure_inj.1 h).symm
  · exact absurd h (failModel_ne_pure _ _)

/-- A JS `i - j` that returned a value returned the exact difference. -/
theorem sub_int_eq_pure {ε : Type} {i j : Int} {r : JsNum}
    (h : (JsNum.sub (.int i) (.int j) : JsResult ε JsNum) = pure r) : r = .int (i - j) := by
  by_cases hj : j = 0
  · subst hj
    have h : (JsNum.add (.int i) .negZero : JsResult ε JsNum) = pure r := h
    simp only [JsNum.add] at h
    split at h
    · simpa using (pure_inj.1 h).symm
    · exact absurd h (failModel_ne_pure _ _)
  have := add_int_eq_pure (ε := ε) (i := i) (j := -j) (by unfold JsNum.sub at h; simpa [JsNum.flip, hj] using h)
  simpa [Int.sub_eq_add_neg] using this

theorem findM_name {ε : Type} (l : List Account) (n : JsString) :
    TsLean.Array.findM (fun (a : Account) => (pure (a.account == n) : JsResult ε Bool)) l
      = pure (l.find? (fun a => a.account == n)) := by
  induction l with
  | nil => rfl
  | cons a as ih =>
    simp only [TsLean.Array.findM, List.find?_cons]
    cases h : (a.account == n) <;> simp [ih]

/-- The emitted `lookupBalance` is the first-match lookup (`Array.find`). -/
theorem lookupBalance_eq {ε : Type} (l : List Account) (n : JsString) :
    lookupBalance (ε := ε) l n = pure ((l.find? (fun a => a.account == n)).map (·.balance)) := by
  unfold lookupBalance
  simp only [findM_name]
  cases h : l.find? (fun a => a.account == n) <;> simp [Option.getDM]

/-! ## The pointwise-update accounting lemma

Both the debit and the in-place credit are a `mapM` that moves the balance of
every entry named `n` by `d` and keeps the others; one lemma covers both. -/

theorem update_accounting {ε : Type} (f : Account → JsResult ε Account) (n : JsString) (d : Int)
    (hf : ∀ a b i, a.balance = .int i → f a = pure b →
      b = (if a.account = n then { account := a.account, balance := .int (i + d) } else a)) :
    ∀ {xs ys : List Account}, Pw (fun x y => f x = pure y) xs ys → IntBalances xs →
      IntBalances ys ∧ totalBalance ys = totalBalance xs + d * countName xs n
        ∧ ∀ m, countName ys m = countName xs m := by
  intro xs ys hpw
  induction hpw with
  | nil => intro _; exact ⟨fun _ h => (by cases h), (by simp [totalBalance, countName]), fun _ => rfl⟩
  | @cons a b as bs hab _ ih =>
    intro hint
    obtain ⟨i, hi⟩ := hint a (by simp)
    obtain ⟨h1, h2, h3⟩ := ih (fun x hx => hint x (by simp [hx]))
    have hb := hf a b i hi hab
    by_cases hn : a.account = n
    · simp only [hn, ite_true] at hb
      subst hb
      refine ⟨?_, ?_, ?_⟩
      · intro x hx
        simp only [List.mem_cons] at hx
        rcases hx with rfl | hx
        · exact ⟨_, rfl⟩
        · exact h1 x hx
      · simp only [totalBalance, countName, hn, ite_true, h2, hi, bal, Int.natCast_add, Int.mul_add]
        omega
      · intro m
        simp only [countName, h3, hn]
    · simp only [hn, ite_false] at hb
      subst hb
      refine ⟨?_, ?_, ?_⟩
      · intro x hx
        simp only [List.mem_cons] at hx
        rcases hx with rfl | hx
        · exact ⟨i, hi⟩
        · exact h1 x hx
      · simp only [totalBalance, countName, hn, ite_false, h2, Nat.zero_add]
        omega
      · intro m
        simp only [countName, h3]

/-! ## Lemma A — appending one fresh account -/

theorem total_append_single (l : List Account) (n : JsString) (v : Int) :
    totalBalance (l ++ [{ account := n, balance := .int v }]) = totalBalance l + v := by
  induction l with
  | nil => simp [totalBalance, bal]
  | cons a as ih => simp only [List.cons_append, totalBalance, ih]; omega

theorem count_append_single (l : List Account) (n : JsString) (v : JsNum) :
    countName (l ++ [{ account := n, balance := v }]) n = countName l n + 1 := by
  induction l with
  | nil => simp [countName]
  | cons a as ih => simp only [List.cons_append, countName, ih]; omega

/-- The legacy DP-M05 bridge, re-targeted: `countName` is core `List.countP`
over the emitted name test (`a.account === n`). -/
theorem countName_eq_countP (l : List Account) (n : JsString) :
    countName l n = l.countP (fun a => a.account == n) := by
  induction l with
  | nil => rfl
  | cons a as ih =>
    by_cases h : a.account = n
    · simp [countName, h, ih]; omega
    · simp [countName, h, ih]

theorem count_of_find_none (l : List Account) (n : JsString)
    (h : l.find? (fun a => a.account == n) = none) : countName l n = 0 := by
  induction l with
  | nil => rfl
  | cons x xs ih =>
    cases hb : (x.account == n)
    · have hx : ¬x.account = n := by simpa using hb
      simp only [List.find?_cons, hb] at h
      simp [countName, hx, ih h]
    · simp only [List.find?_cons, hb] at h; cases h

/-- A zero count means the name is absent. -/
theorem find_none_of_count_zero (l : List Account) (n : JsString)
    (h : countName l n = 0) : l.find? (fun a => a.account == n) = none := by
  induction l with
  | nil => rfl
  | cons a as ih =>
    by_cases hp : a.account = n
    · simp [countName, hp] at h
    · simp only [countName, hp, ite_false, Nat.zero_add] at h
      simp [hp, ih h]

/-- A present name has a positive count. -/
theorem count_pos_of_find_some (l : List Account) (n : JsString) (a : Account)
    (h : l.find? (fun a => a.account == n) = some a) : 0 < countName l n := by
  induction l with
  | nil => simp at h
  | cons x xs ih =>
    cases hb : (x.account == n)
    · have hx : ¬x.account = n := by simpa using hb
      simp only [List.find?_cons, hb] at h
      simp only [countName, hx, ite_false]; have := ih h; omega
    · have hx : x.account = n := by simpa using hb
      simp only [countName, hx, ite_true]; omega

/-! ## The emitted `applyCredit` -/

/-- `applyCredit` on an absent name appends one entry holding `amount`. -/
theorem applyCredit_absent {ε : Type} (l l' : List Account) (to_ : JsString) (k : Int)
    (hf : l.find? (fun a => a.account == to_) = none)
    (h : applyCredit (ε := ε) l to_ (.int k) = pure l') :
    l' = l ++ [{ account := to_, balance := .int k }] := by
  unfold applyCredit at h
  simp only [findM_name] at h
  simp [hf] at h
  exact (pure_inj.1 h).symm

/-- `applyCredit` on a present name adds `amount` to every entry of that
name, in place: the accounting identity and every name count. -/
theorem applyCredit_present {ε : Type} (l l' : List Account) (to_ : JsString) (k : Int) (t : Account)
    (hf : l.find? (fun a => a.account == to_) = some t) (hint : IntBalances l)
    (h : applyCredit (ε := ε) l to_ (.int k) = pure l') :
    IntBalances l' ∧ totalBalance l' = totalBalance l + k * countName l to_
      ∧ ∀ m, countName l' m = countName l m := by
  unfold applyCredit at h
  simp only [findM_name] at h
  simp [hf] at h
  refine update_accounting _ to_ k ?_ (mapM_eq_pure _ _ _ h) hint
  intro a b j hj hab
  by_cases hn : a.account = to_
  · simp only [hn, ite_true, hj] at hab ⊢
    obtain ⟨r, hr, rfl⟩ := (map_eq_pure_iff _ _ _).1 hab
    rw [add_int_eq_pure hr]
  · simp only [hn, ite_false] at hab ⊢
    exact (pure_inj.1 hab).symm

/-- Lemma C1 — credit accounting: a successful credit adds exactly
`amount ×` the number of `to`-entries AFTER the credit, for any ledger with
integral balances (one statement covers the append and the in-place rows). -/
theorem credit_total {ε : Type} (l l' : List Account) (to_ : JsString) (k : Int)
    (hint : IntBalances l) (h : applyCredit (ε := ε) l to_ (.int k) = pure l') :
    IntBalances l' ∧ totalBalance l' = totalBalance l + k * countName l' to_ := by
  cases hf : l.find? (fun a => a.account == to_) with
  | none =>
    obtain rfl := applyCredit_absent l l' to_ k hf h
    refine ⟨?_, ?_⟩
    · intro x hx
      simp only [List.mem_append, List.mem_singleton] at hx
      rcases hx with hx | rfl
      · exact hint x hx
      · exact ⟨k, rfl⟩
    · rw [total_append_single, count_append_single, count_of_find_none _ _ hf]; omega
  | some t =>
    obtain ⟨h1, h2, h3⟩ := applyCredit_present l l' to_ k t hf hint h
    exact ⟨h1, by rw [h2, h3]⟩

/-- The in-place credit preserves every name count (both branches of the
credit conditional keep the entry's name). -/
theorem count_map_credit {ε : Type} (l l' : List Account) (to_ : JsString) (k : Int) (t : Account)
    (hf : l.find? (fun a => a.account == to_) = some t) (hint : IntBalances l)
    (h : applyCredit (ε := ε) l to_ (.int k) = pure l') (n : JsString) :
    countName l' n = countName l n :=
  (applyCredit_present l l' to_ k t hf hint h).2.2 n

/-- If `to` is present, crediting does not change its entry count. -/
theorem credit_count_present {ε : Type} (l l' : List Account) (to_ : JsString) (k : Int) (t : Account)
    (hf : l.find? (fun a => a.account == to_) = some t) (hint : IntBalances l)
    (h : applyCredit (ε := ε) l to_ (.int k) = pure l') :
    countName l' to_ = countName l to_ :=
  count_map_credit l l' to_ k t hf hint h to_

/-- If `to` is absent, crediting appends exactly one entry: the count becomes 1. -/
theorem credit_count_absent {ε : Type} (l l' : List Account) (to_ : JsString) (k : Int)
    (hf : l.find? (fun a => a.account == to_) = none)
    (h : applyCredit (ε := ε) l to_ (.int k) = pure l') :
    countName l' to_ = 1 := by
  obtain rfl := applyCredit_absent l l' to_ k hf h
  rw [count_append_single, count_of_find_none _ _ hf]

/-! ## The emitted debit -/

/-- Lemma C2 — debit accounting, additive form, UNCONDITIONAL over `Int`: a
successful debit moves exactly `amount ×` the count of `from`-entries. The
legacy `Nat` statement needed every `from`-entry to hold at least `amount`
(`hsuff`) only because `Nat` subtraction truncates; that hypothesis is gone. -/
theorem debit_total {ε : Type} (l l' : List Account) (from_ : JsString) (k : Int)
    (hint : IntBalances l) (h : TsLean.Array.mapM (debitStep (ε := ε) from_ (.int k)) l = pure l') :
    IntBalances l' ∧ totalBalance l' + k * countName l from_ = totalBalance l := by
  obtain ⟨h1, h2, -⟩ := update_accounting (debitStep from_ (.int k)) from_ (-k) (by
    intro a b j hj hab
    by_cases hn : a.account = from_
    · simp only [debitStep, hn, ite_true, hj] at hab ⊢
      obtain ⟨r, hr, rfl⟩ := (map_eq_pure_iff _ _ _).1 hab
      rw [sub_int_eq_pure hr, Int.sub_eq_add_neg]
    · simp only [debitStep, hn, ite_false] at hab ⊢
      exact (pure_inj.1 hab).symm) (mapM_eq_pure _ _ _ h) hint
  refine ⟨h1, ?_⟩
  rw [h2, Int.neg_mul]
  omega

/-- The debit preserves every name count (for ANY queried name: both branches
of the debit conditional keep the entry's name). -/
theorem count_map_debit {ε : Type} (l l' : List Account) (from_ : JsString) (k : Int)
    (hint : IntBalances l) (h : TsLean.Array.mapM (debitStep (ε := ε) from_ (.int k)) l = pure l')
    (n : JsString) : countName l' n = countName l n := by
  refine (update_accounting (debitStep from_ (.int k)) from_ (-k) ?_ (mapM_eq_pure _ _ _ h) hint).2.2 n
  intro a b j hj hab
  by_cases hn : a.account = from_
  · simp only [debitStep, hn, ite_true, hj] at hab ⊢
    obtain ⟨r, hr, rfl⟩ := (map_eq_pure_iff _ _ _).1 hab
    rw [sub_int_eq_pure hr, Int.sub_eq_add_neg]
  · simp only [debitStep, hn, ite_false] at hab ⊢
    exact (pure_inj.1 hab).symm

/-! ## THE general conservation theorem -/

/-- Full n-account conservation (BDD-S07/S12-class, EV-14): a SUCCESSFUL
transfer (the emitted effect returned an outcome tagged `"Transferred"`)
conserves the total balance over ANY ledger whose balances are integral and
whose `from`/`to` names are unique. Every arithmetic step stayed in the safe
range (a step outside it is a model failure, not an outcome). No sufficiency
hypothesis: the emitted guard and uniqueness give it, and `Int` does not
truncate. The resulting balances stay integral. -/
theorem transfer_conserves_general (accounts : List Account) (from_ to : JsString) (k : Int)
    (o : Record_TransferOutcome)
    (hint : IntBalances accounts)
    (huniq_from : countName accounts from_ ≤ 1)
    (huniq_to : countName accounts to ≤ 1)
    (hsucc : runTransfer accounts from_ to (.int k) = pure o)
    (htag : o._tag = JsString.ofUtf16 "Transferred") :
    IntBalances o.accounts ∧ totalBalance o.accounts = totalBalance accounts := by
  have hTF : JsString.ofUtf16 "Failed" ≠ JsString.ofUtf16 "Transferred" := by decide
  -- Every rejection branch returns a `"Failed"` outcome:
  by_cases hk : k ≤ 0
  · simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, hk] at hsucc
    obtain rfl := pure_inj.1 hsucc; exact absurd htag hTF
  cases hf : accounts.find? (fun a => a.account == from_) with
  | none =>
    simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, lookupBalance_eq, hk, hf] at hsucc
    obtain rfl := pure_inj.1 hsucc; exact absurd htag hTF
  | some src =>
    obtain ⟨i, hi⟩ := hint src (List.mem_of_find?_eq_some hf)
    by_cases hik : i < k
    · simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, lookupBalance_eq, hk, hf, hi,
        Option.getDM, JsNum.lt, hik] at hsucc
      obtain rfl := pure_inj.1 hsucc; exact absurd htag hTF
    -- The success branch: debit, then credit.
    simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, lookupBalance_eq, hk, hf, hi,
        Option.getDM, JsNum.lt, hik] at hsucc
    obtain ⟨deb, hdeb, hrest⟩ := (bind_eq_pure_iff _ _ _).1 hsucc
    obtain ⟨cred, hcred, rfl⟩ := (map_eq_pure_iff _ _ _).1 hrest
    -- The source exists and is unique: the from-count is exactly 1.
    have hcf : countName accounts from_ = 1 := by
      have := count_pos_of_find_some _ _ _ hf; omega
    obtain ⟨hdi, hdt⟩ := debit_total accounts deb from_ k hint hdeb
    have hdc := count_map_debit accounts deb from_ k hint hdeb
    obtain ⟨hci, hct⟩ := credit_total deb cred to k hdi hcred
    -- The credited to-count is 1: appended fresh, or present and unique.
    have hct1 : countName cred to = 1 := by
      cases hft : deb.find? (fun a => a.account == to) with
      | none => exact credit_count_absent deb cred to k hft hcred
      | some t =>
        rw [credit_count_present deb cred to k t hft hdi hcred]
        have := count_pos_of_find_some _ _ _ hft
        rw [hdc] at this ⊢; omega
    refine ⟨hci, ?_⟩
    simp only
    rw [hct, hct1, ← hdt, hcf]

/-! ## Why uniqueness is a precondition (EV-13a) -/

/-- The EV-13a witness, replayed on the emitted `transfer`: three entries all
named `"1"` holding 1 each, transfer 1 from `"1"` to `"0"`. The guard reads
the first hit (balance 1 ≥ 1), all three duplicates are debited, the fresh
target is credited once: a successful transfer takes the total from 3 to 1.
`transfer_conserves_general` therefore needs `huniq_from`. -/
theorem transfer_duplicate_names_break_conservation :
    let one := JsString.ofUtf16 "1"
    let ledger : List Account :=
      [{ account := one, balance := .int 1 }, { account := one, balance := .int 1 },
       { account := one, balance := .int 1 }]
    ∃ o, runTransfer ledger one (JsString.ofUtf16 "0") (.int 1) = pure o
      ∧ o._tag = JsString.ofUtf16 "Transferred"
      ∧ totalBalance ledger = 3 ∧ totalBalance o.accounts = 1 := by
  have h10 : JsString.ofUtf16 "1" ≠ JsString.ofUtf16 "0" := by decide
  have hsub : (JsNum.sub (.int 1) (.int 1) : JsResult Fx JsNum) = pure (.int 0) :=
    JsNum.sub_int_safe (by decide) (by decide) (by decide)
  refine ⟨{ _tag := JsString.ofUtf16 "Transferred",
            accounts := [{ account := JsString.ofUtf16 "1", balance := .int 0 },
              { account := JsString.ofUtf16 "1", balance := .int 0 },
              { account := JsString.ofUtf16 "1", balance := .int 0 },
              { account := JsString.ofUtf16 "0", balance := .int 1 }],
            error := JsString.ofUtf16 "" }, ?_, rfl, rfl, rfl⟩
  simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, JsNum.lt, lookupBalance_eq,
      Option.getDM, TsLean.Array.mapM, hsub, applyCredit, findM_name, h10]

end TsLeanProofs.LedgerAccounting
