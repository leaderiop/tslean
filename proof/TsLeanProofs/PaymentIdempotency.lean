import TsLean
import TsLeanCorpus.Apps.PaymentService

/-!
# PaymentIdempotency — the stored-receipt path issues no charge (T-P5-04b)

Port of `proof/Proof/PaymentIdempotency.lean` (REQ-EL-001, BDD-S02/S03) to the
new pipeline. The theorems are stated over the EMITTED definitions of
`fixtures/apps/payment-service.ts` (`lean/TsLeanCorpus/Apps/PaymentService.lean`)
through the `TsLean` facade only; the legacy `EL.PaymentService` model is not
used.

`processPayment` returns an `Effect<PaymentOutcome>`, which the Effect adapter
(T-P5-03a/b, EL-COMP-011) emits as `JsResult ε (EffM Unit Empty PaymentOutcome)`:
building the effect is one computation, running it on the (empty) services
record `()` is the second. Each statement therefore says that building
succeeds, then what the run answers.

`findReceipt` uses `Array.prototype.find` with a pure predicate; its meaning is
`storedReceipt`, the receipt of the first stored payment with that id
(`findReceipt_eq`, for every failure type). The hypothesis of the legacy
theorem, `findReceipt s id = some r`, becomes `storedReceipt s id = some r`.

Contract boundary (DP-M09): the payment gateway is outside the verified model,
as in the legacy proof.
-/

namespace TsLeanProofs.PaymentIdempotency

open TsLean TsLeanCorpus.Apps.PaymentService

/-- `findM` with a pure predicate is `List.find?`, as a computation. -/
theorem findM_pure_eq {ε α : Type} (q : α → Bool) :
    ∀ xs : List α,
      TsLean.Array.findM (ε := ε) (fun x => pure (q x)) xs = pure (xs.find? q) := by
  intro xs
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    cases hq : q x
    · simp [TsLean.Array.findM, hq, ih, List.find?]
    · simp [TsLean.Array.findM, hq, List.find?]

/-- The meaning of `findReceipt`: the receipt of the first stored payment whose
id is `id`, if any. -/
def storedReceipt (s : Record_PaymentState) (id : JsString) : Option JsString :=
  (s.payments.find? (fun p => p.paymentId == id)).map (·.receipt)

/-- `findReceipt` never fails and answers `storedReceipt`. -/
theorem findReceipt_eq {ε : Type} (s : Record_PaymentState) (id : JsString) :
    findReceipt (ε := ε) s id = pure (storedReceipt s id) := by
  unfold findReceipt storedReceipt
  rw [findM_pure_eq (fun p : Record_PaymentRecord => p.paymentId == id)]
  cases s.payments.find? (fun p => p.paymentId == id) <;> simp [Option.getDM]

/-- The outcome `processPayment` answers when the receipt `r` is stored. -/
def storedOutcome (s : Record_PaymentState) (r : JsString) : Record_PaymentOutcome :=
  ({ _tag := JsString.ofUtf16 "Stored", state := s, receipt := r,
     chargesIssued := JsNum.int 0 } : Record_PaymentOutcome)

/-- The exact run: a stored receipt is returned tagged `"Stored"`, with the
state unchanged and zero charges, for every state and id. -/
theorem processPayment_stored {ε : Type}
    (s : Record_PaymentState) (id r : JsString) (hf : storedReceipt s id = some r) :
    ∃ eff, run (processPayment (ε := ε) s id) = some (.ok eff) ∧
      run (eff ()) = some (.ok (storedOutcome s r)) := by
  refine ⟨_, rfl, ?_⟩
  simp [TsLean.Lib.Effect.mapM, findReceipt_eq, hf, Option.getDM, storedOutcome]

/-- Legacy `no_additional_charge_on_stored_key`: a stored receipt is returned
with zero additional charges, for every state and id. -/
theorem no_additional_charge_on_stored_key {ε : Type}
    (s : Record_PaymentState) (id r : JsString) (hf : storedReceipt s id = some r) :
    ∃ eff, run (processPayment (ε := ε) s id) = some (.ok eff) ∧
      ∃ out : Record_PaymentOutcome, run (eff ()) = some (.ok out) ∧
        out.receipt = r ∧ out.chargesIssued = JsNum.int 0 := by
  obtain ⟨eff, h₁, h₂⟩ := processPayment_stored (ε := ε) s id r hf
  exact ⟨eff, h₁, _, h₂, rfl, rfl⟩

/-- Legacy `no_additional_charge_on_stored`: the same statement under the
scenario's argument names (BDD-S02). -/
theorem no_additional_charge_on_stored {ε : Type}
    (state : Record_PaymentState) (id r : JsString) (h : storedReceipt state id = some r) :
    ∃ eff, run (processPayment (ε := ε) state id) = some (.ok eff) ∧
      ∃ out : Record_PaymentOutcome, run (eff ()) = some (.ok out) ∧
        out.receipt = r ∧ out.chargesIssued = JsNum.int 0 :=
  no_additional_charge_on_stored_key state id r h

end TsLeanProofs.PaymentIdempotency
