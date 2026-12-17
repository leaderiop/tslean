import TsLean
import TsLeanCorpus.Apps.LedgerService
import TsLeanProofs.LedgerAccounting

/-!
# TransferSafety — REQ-EL-002 (BDD-S07/S08/S09-class) over the translated ledger (T-P5-04c)

Port of the legacy `proof/Proof/TransferSafety.lean` to the new pipeline: the
statements are about the emitted `TsLeanCorpus.Apps.LedgerService.transfer`
(run to its outcome by `LedgerAccounting.runTransfer`), over `JsNum`
balances and amounts, using only the `TsLean.Spec` facade lemmas.

* A rejected transfer leaves the ledger untouched and reports the typed error,
  for ALL states (S08). The legacy `Nat` statement covered only `amount = 0`;
  the emitted guard is `amount <= 0`, so the port covers every non-positive
  integral amount, negative ones included.
* The two-account ledger (BDD F02 Examples-table shape) is characterised
  EXACTLY, on every integral row, by `transfer_two_exact`: invalid amount,
  insufficient funds, success, and the one new row the `Nat` model could not
  express — a credit that leaves the safe-integer range is a model failure
  (`unsafeNumber`), never a silently rounded balance. The conservation
  theorems follow from it, with the safe-int preconditions explicit.
-/

namespace TsLeanProofs.TransferSafety

open TsLean TsLean.Spec TsLeanCorpus.Apps.LedgerService
open TsLeanProofs.LedgerAccounting

/-- The rejection outcome `{ _tag: "Failed", accounts, error }`. -/
def failed (accounts : List Account) (error : String) : Record_TransferOutcome :=
  { _tag := JsString.ofUtf16 "Failed", accounts := accounts, error := JsString.ofUtf16 error }

/-- The success outcome `{ _tag: "Transferred", accounts, error: "" }`. -/
def transferred (accounts : List Account) : Record_TransferOutcome :=
  { _tag := JsString.ofUtf16 "Transferred", accounts := accounts, error := JsString.ofUtf16 "" }

/-! ## S08 — rejections leave every balance untouched -/

/-- S08: a non-positive amount is rejected with `InvalidAmount` and the ledger
returned unchanged, for every ledger and every pair of names. -/
theorem reject_invalid_amount_leaves_accounts
    (accounts : List Account) (from_ to : JsString) (k : Int) (hk : k ≤ 0) :
    runTransfer accounts from_ to (.int k) = pure (failed accounts "InvalidAmount") := by
  simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, hk, failed]

/-- S08: on the empty ledger every positive amount is rejected with
`InsufficientFunds` (the source account does not exist). -/
theorem reject_insufficient_funds_on_empty_ledger
    (from_ to : JsString) (k : Int) (h : 0 < k) :
    runTransfer [] from_ to (.int k) = pure (failed [] "InsufficientFunds") := by
  have hk : ¬k ≤ 0 := by omega
  simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, lookupBalance_eq, hk, failed]

/-! ## The two-account ledger, exactly -/

/-- Two-account ledger shape (the BDD F02 Examples-table shape). -/
def twoLedger (x y : Int) : List Account :=
  [{ account := JsString.ofUtf16 "a", balance := .int x },
   { account := JsString.ofUtf16 "b", balance := .int y }]

/-- Every integral row of an `a → b` transfer on the two-account ledger:
non-positive amounts and overdrafts are rejected with the ledger unchanged; a
valid amount moves exactly `k` when the touched balances are safe integers,
and is a model failure (`unsafeNumber`, where JavaScript would round)
otherwise. -/
theorem transfer_two_exact (x y k : Int) :
    runTransfer (twoLedger x y) (JsString.ofUtf16 "a") (JsString.ofUtf16 "b") (.int k)
      = if k ≤ 0 then pure (failed (twoLedger x y) "InvalidAmount")
        else if x < k then pure (failed (twoLedger x y) "InsufficientFunds")
        else if JsNum.safeInt x ∧ JsNum.safeInt y ∧ JsNum.safeInt (y + k) then
          pure (transferred (twoLedger (x - k) (y + k)))
        else failModel .unsafeNumber := by
  have hab : JsString.ofUtf16 "a" ≠ JsString.ofUtf16 "b" := by decide
  have hba : JsString.ofUtf16 "b" ≠ JsString.ofUtf16 "a" := by decide
  by_cases hk : k ≤ 0
  · simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, hk, failed]
  by_cases hxk : x < k
  · simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, JsNum.lt, lookupBalance_eq,
      Option.getDM, twoLedger, hk, hxk, failed]
  simp only [hk, hxk, ite_false]
  -- On a valid amount the debit is safe exactly when `x` is (0 < k ≤ x).
  by_cases hx : JsNum.safeInt x
  · have hsk : JsNum.safeInt k := by
      simp only [JsNum.safeInt, JsNum.MAX_SAFE] at hx ⊢; omega
    have hsxk : JsNum.safeInt (x - k) := by
      simp only [JsNum.safeInt, JsNum.MAX_SAFE] at hx ⊢; omega
    have hsub : (JsNum.sub (.int x) (.int k) : JsResult Fx JsNum) = pure (.int (x - k)) :=
      JsNum.sub_int_safe hx hsk hsxk
    by_cases hy : JsNum.safeInt y ∧ JsNum.safeInt (y + k)
    · have hadd : (JsNum.add (.int y) (.int k) : JsResult Fx JsNum) = pure (.int (y + k)) :=
        JsNum.add_int_safe hy.1 hsk hy.2
      rw [ite_eq_left ⟨hx, hy⟩]
      simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, JsNum.lt, lookupBalance_eq,
        Option.getDM, twoLedger, hk, hxk, TsLean.Array.mapM, hsub, hadd, applyCredit, findM_name,
        hab, hba, transferred]
    · have hadd : (JsNum.add (.int y) (.int k) : JsResult Fx JsNum) = failModel .unsafeNumber := by
        simp only [JsNum.add]
        rw [ite_eq_right (fun h => hy ⟨h.1, h.2.2⟩)]
      rw [ite_eq_right (fun h => hy h.2)]
      simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, JsNum.lt, lookupBalance_eq,
        Option.getDM, twoLedger, hk, hxk, TsLean.Array.mapM, hsub, hadd, applyCredit, findM_name,
        hab, hba]
      rfl
  · have hsub : (JsNum.sub (.int x) (.int k) : JsResult Fx JsNum) = failModel .unsafeNumber := by
      unfold JsNum.sub
      show JsNum.add (.int x) (.int (-k)) = _
      simp only [JsNum.add]
      rw [ite_eq_right (fun h => hx h.1)]
    rw [ite_eq_right (fun h => hx h.1)]
    simp [runTransfer, transfer, TsLean.Lib.Effect.mapM, JsNum.le, JsNum.lt, lookupBalance_eq,
      Option.getDM, twoLedger, hk, hxk, TsLean.Array.mapM, hsub]
    rfl

/-! ## S07 / S09 on the two-account ledger -/

/-- S09-class: a rejected transfer (overdrawn or non-positive) leaves the
two-account ledger unchanged and is tagged `"Failed"`. -/
theorem transfer_two_rejected (x y k : Int) (h : x < k ∨ k ≤ 0) :
    ∃ o, runTransfer (twoLedger x y) (JsString.ofUtf16 "a") (JsString.ofUtf16 "b") (.int k) = pure o
      ∧ o.accounts = twoLedger x y ∧ o._tag = JsString.ofUtf16 "Failed" := by
  rw [transfer_two_exact]
  by_cases hk : k ≤ 0
  · exact ⟨_, ite_eq_left hk, rfl, rfl⟩
  · have hxk : x < k := by omega
    exact ⟨_, by rw [ite_eq_right hk, ite_eq_left hxk], rfl, rfl⟩

/-- S09-class: a successful transfer moves exactly `k`: the outcome is the
two-account ledger with the balances shifted. -/
theorem transfer_two_success (x y k : Int) (h1 : 0 < k) (h2 : k ≤ x)
    (hx : JsNum.safeInt x) (hy : JsNum.safeInt y) (hyk : JsNum.safeInt (y + k)) :
    runTransfer (twoLedger x y) (JsString.ofUtf16 "a") (JsString.ofUtf16 "b") (.int k)
      = pure (transferred (twoLedger (x - k) (y + k))) := by
  rw [transfer_two_exact, ite_eq_right (by omega), ite_eq_right (by omega), ite_eq_left ⟨hx, hy, hyk⟩]

/-- S07-class conservation: on the two-account ledger a valid transfer whose
balances are safe integers succeeds and keeps the total `x + y`, for ALL such
balances and amounts (universal, not tested rows). -/
theorem transfer_conserves_two_account (x y k : Int) (h1 : 0 < k) (h2 : k ≤ x)
    (hx : JsNum.safeInt x) (hy : JsNum.safeInt y) (hyk : JsNum.safeInt (y + k)) :
    ∃ o, runTransfer (twoLedger x y) (JsString.ofUtf16 "a") (JsString.ofUtf16 "b") (.int k) = pure o
      ∧ totalBalance o.accounts = x + y := by
  refine ⟨_, transfer_two_success x y k h1 h2 hx hy hyk, ?_⟩
  simp [transferred, twoLedger, totalBalance, bal]; omega

/-- S09: a sequence of `a → b` transfers threads the ledger; a model failure
stops the sequence. -/
def runTransfers (accounts : List Account) : List Int → JsResult Fx (List Account)
  | [] => pure accounts
  | k :: rest => do
      let o ← runTransfer accounts (JsString.ofUtf16 "a") (JsString.ofUtf16 "b") (.int k)
      runTransfers o.accounts rest

/-- S09: the total balance is conserved across ANY sequence of `a → b`
transfers on the two-account ledger that runs to completion: rejected
attempts are structural no-ops, valid ones move exactly the amount, and the
only other row (a balance leaving the safe range) fails the whole sequence
instead of returning a ledger. Universal over starting balances and every
integral amount, with no safety premise: completion certifies it. -/
theorem runTransfers_conserves_total (x y : Int) (amounts : List Int) (l : List Account)
    (h : runTransfers (twoLedger x y) amounts = pure l) :
    totalBalance l = x + y := by
  induction amounts generalizing x y with
  | nil =>
    simp only [runTransfers] at h
    obtain rfl := (pure_inj.1 h).symm
    simp [twoLedger, totalBalance, bal]
  | cons k rest ih =>
    simp only [runTransfers] at h
    obtain ⟨o, ho, hrest⟩ := (bind_eq_pure_iff _ _ _).1 h
    rw [transfer_two_exact] at ho
    by_cases hk : k ≤ 0
    · rw [ite_eq_left hk] at ho
      obtain rfl := (pure_inj.1 ho).symm
      exact ih x y hrest
    by_cases hxk : x < k
    · rw [ite_eq_right hk, ite_eq_left hxk] at ho
      obtain rfl := (pure_inj.1 ho).symm
      exact ih x y hrest
    rw [ite_eq_right hk, ite_eq_right hxk] at ho
    split at ho
    · obtain rfl := (pure_inj.1 ho).symm
      have := ih (x - k) (y + k) hrest
      omega
    · exact absurd ho (failModel_ne_pure _ _)

end TsLeanProofs.TransferSafety
