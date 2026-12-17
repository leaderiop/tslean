import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.PaymentPort
import TsLeanProofs.ServicePort

/-!
# PaymentPort — the gateway port, ported to the new model (T-P5-04a)

Port of the legacy `proof/Proof/PaymentPort.lean` (CCR-EL-043/044) onto the
translated module `TsLeanCorpus.Apps.PaymentPort` (`fixtures/apps/payment-port.ts`).

Contract boundary: Contracts/payment-gateway.json v1.1 (the gateway; the
counted-once clause in ghost-log form, witnessed by `stubGateway_spec`).

The gateway is PRD §27's own contract example ("a successful charge is counted
exactly once"). The clause needs call history, which the direct-value model
does not carry, so per CCR-EL-044 it lives here as an explicit ghost log and
is consumed only by the handler-instantiation lemma. The program theorems carry
an empty reliance footprint on the gateway where the property is structural
(bounds, decline propagation, receipt backing): the handler can be anything.

**Changes from the legacy model.** The amount is the JavaScript number
`JsNum` (the legacy model used `Nat`), and so is `chargesIssued`
(`JsNum.int 0` / `JsNum.int 1`). The legacy precondition
`findReceipt state id = none` is now stated on the pure domain value it
denotes, `state.payments.find? (·.paymentId == id) = none`
(`findReceipt_ok` proves that `findReceipt` computes exactly that lookup and
never fails). The ghost log keeps a natural-number *count* of charges: it is
proof bookkeeping, not a translated value, and the logged amount is a `JsNum`.
-/

namespace TsLeanProofs.PaymentPort

open TsLean TsLean.Lib.Effect TsLeanProofs.ServicePort TsLeanCorpus.Apps.PaymentPort

/-! ## Facts about the translated helpers -/

/-- An embedding that keeps the error type is the projected run itself. -/
theorem embed_id_apply {R R1 E A : Type} (π : R → R1) (ea : EffM R1 E A) (r : R) :
    embed π (fun x => x) ea r = ea (π r) := by
  unfold embed
  show ExceptT.mk _ = ExceptT.mk (ea (π r)).run
  congr 1
  generalize (ea (π r)).run = o
  rcases o with _ | (((e | d) | m) | a) <;> rfl

theorem eq_of_run_eq {ε α : Type} {x y : JsResult ε α} (h : TsLean.run x = TsLean.run y) : x = y :=
  h

/-- `findReceipt` is the receipt of the first payment with the id, and never
fails, for every error type. -/
theorem findReceipt_ok {ε : Type} (state : Record_PaymentState) (id : JsString) :
    Ok (findReceipt (ε := ε) state id)
      ((state.payments.find? (fun p => p.paymentId == id)).map (·.receipt)) := by
  unfold findReceipt
  rw [ok_bind]
  refine ⟨state.payments.find? (fun p => p.paymentId == id),
    TsLean.Array.findM_pure_total _ _ (fun _ => rfl) _, ?_⟩
  cases state.payments.find? (fun p => p.paymentId == id) with
  | none => rfl
  | some c => rfl

theorem findReceipt_eq {ε : Type} (state : Record_PaymentState) (id : JsString) :
    findReceipt (ε := ε) state id =
      pure ((state.payments.find? (fun p => p.paymentId == id)).map (·.receipt)) :=
  eq_of_run_eq (findReceipt_ok state id)

/-! ## The ghost log and the gateway contract -/

/-- The ghost log: how many successful charges `p` has in the history. -/
def chargedOnce (log : List (JsString × JsNum)) (p : JsString) : Nat :=
  log.countP (fun q => q.1 = p)

/-- PRD §27's contract, ghost-log form (CCR-EL-044): appending a successful
charge for `p` to a history where `p` was uncharged raises the count to
exactly one. Handler-instantiation lemmas discharge this; program proofs never
mention `chargedOnce`. -/
def Gateway.Spec (gw : Record_GatewayService) : Prop :=
  ∀ p a r log, Ok (runEff (gw.charge p a) ()) r →
    chargedOnce log p = 0 → chargedOnce (log ++ [(p, a)]) p = 1

/-! ## The program theorems (empty reliance footprint on the gateway) -/

/-- INV-PP-001 — charge bounds: a successful checkout issues 0 or 1 charges. -/
theorem checkout_charge_bounds
    (svc : Record_ServicesGatewayᵤ002D2f4efb4dc8c1) (id : JsString) (state : Record_PaymentState)
    (amount : JsNum) (r : Record_PaymentOutcome)
    (hok : Ok (runEff (checkout id state amount) svc) r) :
    r.chargesIssued = JsNum.int 0 ∨ r.chargesIssued = JsNum.int 1 := by
  rw [checkout] at hok
  have hok := (ok_runEff_pure _ _ _).1 hok
  simp only [findReceipt_eq, ok_bind, ok_pure, exists_eq_left'] at hok
  split at hok
  · -- a stored receipt short-circuits: zero charges
    simp only [ok_bind] at hok
    obtain ⟨_, _, hr⟩ := hok
    have hr := (ok_pure _ _).1 hr
    subst hr
    exact Or.inl rfl
  · -- a fresh payment goes through the gateway: one charge
    simp only [ok_bind, ok_liftJs] at hok
    obtain ⟨_, _, _, _, hr⟩ := hok
    have hr := (ok_pure _ _).1 hr
    subst hr
    exact Or.inr rfl

/-- INV-PP-002 — decline propagation: on a fresh payment, a gateway decline
aborts checkout with the gateway's error verbatim (E-channel values flow
op → program untouched). -/
theorem checkout_decline_propagates
    (svc : Record_ServicesGatewayᵤ002D2f4efb4dc8c1) (id : JsString) (state : Record_PaymentState)
    (amount : JsNum) (e : JsString)
    (hfresh : state.payments.find? (fun p => p.paymentId == id) = none)
    (hcharge : TsLean.run (runEff (svc.Gateway.charge id amount) ()) = some (.error (.thrown (.fail e)))) :
    TsLean.run (runEff (checkout id state amount) svc) = some (.error (.thrown (.fail e))) := by
  simp only [checkout, runEff_pure_fun, pure_bind, findReceipt_eq, hfresh, Option.map_none,
    Option.isNone_none, Bool.not_true, Bool.false_eq_true, ↓reduceIte, embed_id_apply]
  rw [← bind_assoc]
  change TsLean.run (runEff (svc.Gateway.charge id amount) () >>= _) = _
  rw [run_bind, hcharge]
  rfl

/-- INV-PP-003 — receipt backed by gateway: a fresh successful checkout is
`Charged` and its receipt embeds the gateway's authorization code. -/
theorem checkout_receipt_backed
    (svc : Record_ServicesGatewayᵤ002D2f4efb4dc8c1) (id : JsString) (state : Record_PaymentState)
    (amount : JsNum) (res : Record_GatewayResult)
    (hfresh : state.payments.find? (fun p => p.paymentId == id) = none)
    (hcharge : Ok (runEff (svc.Gateway.charge id amount) ()) res)
    (r : Record_PaymentOutcome) (hok : Ok (runEff (checkout id state amount) svc) r) :
    r._tag = JsString.ofUtf16 "Charged" ∧ r.receipt = (JsString.ofUtf16 "R-").append res.authCode := by
  rw [checkout] at hok
  have hok := (ok_runEff_pure _ _ _).1 hok
  simp only [findReceipt_eq, hfresh, Option.map_none, ok_bind, ok_pure, exists_eq_left',
    Option.isNone_none, Bool.not_true, Bool.false_eq_true, ↓reduceIte, ok_liftJs, ok_embed] at hok
  obtain ⟨m, hm, res', hres', hr⟩ := hok
  have hrun : Ok (runEff (svc.Gateway.charge id amount) ()) res' := (ok_runEff _ _ _).2 ⟨m, hm, hres'⟩
  have hsame : res' = res := by
    unfold Ok at hrun hcharge
    rw [hrun] at hcharge
    injection hcharge with h
    injection h
  subst hsame
  subst hr
  exact ⟨rfl, rfl⟩

/-! ## The differential stubs (SVC-D7) and the instantiation lemma -/

/-- SVC-D7 stub — the deterministic handler the TS differential test mirrors. -/
def stubGateway : Record_GatewayService :=
  { charge := fun _ _ => pure (succeed { authCode := JsString.ofUtf16 "AUTH-1" }) }

def decliningGateway : Record_GatewayService :=
  { charge := fun _ _ => pure (fail (JsString.ofUtf16 "GatewayDeclined")) }

/-- CCR-EL-044: the ghost-log clause is discharged as a theorem about the stub —
pure `countP` arithmetic, no program involvement. -/
theorem stubGateway_spec : Gateway.Spec stubGateway := by
  intro p a r log _ hzero
  simp only [chargedOnce] at *
  rw [List.countP_append]
  have hsingle : ([(p, a)] : List (JsString × JsNum)).countP (fun q => q.1 = p) = 1 := by
    simp
  omega

/-- The declined stub: checkout fails with the gateway's error verbatim. -/
theorem checkout_declined_stub :
    TsLean.run (runEff (checkout (JsString.ofUtf16 "p1") { charges := [], payments := [] } (JsNum.int 5))
      { Gateway := decliningGateway }) =
      some (.error (.thrown (.fail (JsString.ofUtf16 "GatewayDeclined")))) := by
  rfl

/-- The charge row `p1 → R-AUTH-1` the ok stub produces. -/
def stubCharge : Record_Charge :=
  { paymentId := JsString.ofUtf16 "p1", receipt := JsString.ofUtf16 "R-AUTH-1" }

/-- The ok stub row: `Charged`, the receipt embeds `AUTH-1`, exactly one charge. -/
theorem checkout_stub_charged :
    TsLean.run (runEff (checkout (JsString.ofUtf16 "p1") { charges := [], payments := [] } (JsNum.int 5))
      { Gateway := stubGateway }) =
      some (.ok
        { _tag := JsString.ofUtf16 "Charged"
          state := { charges := [stubCharge], payments := [stubCharge] }
          receipt := JsString.ofUtf16 "R-AUTH-1"
          chargesIssued := JsNum.int 1 }) := by
  rfl

end TsLeanProofs.PaymentPort
