/-!
# PaymentIdempotency — first proof obligation (REQ-EL-001, BDD-S03-class)

Hand-authored proof over the GENERATED model in `proof/EL/Generated/PaymentService.lean`.
The checked unit is the concatenation (Generated ++ this file) — see `effect-lean check`.
Statement shape follows artifact 04 §6's `one_charge_per_id`: a stored receipt is
returned with zero additional charges, for every state and id (universality is the
point — this is the machine-checked form of BDD-S02's three example rows).
-/

open EL.PaymentService

theorem no_additional_charge_on_stored_key
    (s : PaymentState) (id r : String) (hf : findReceipt s id = some r) :
    (processPayment s id).receipt = r ∧ (processPayment s id).chargesIssued = 0 := by
  unfold processPayment findReceipt
  unfold findReceipt at hf
  rw [hf]
  simp

theorem no_additional_charge_on_stored
    (state : PaymentState) (id : String) (r : String)
    (h : findReceipt state id = some r) :
    (processPayment state id).receipt = r
      ∧ (processPayment state id).chargesIssued = 0 :=
  no_additional_charge_on_stored_key state id r h

#print axioms no_additional_charge_on_stored
