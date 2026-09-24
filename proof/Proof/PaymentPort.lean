open EL.PaymentPort

/-!
# PaymentPort — proof obligations for the gateway port (CCR-EL-043/044)

Contract boundary: Contracts/payment-gateway.json v1.1 (the gateway;
the counted-once clause in ghost-log form, witnessed by stubGateway_spec).

Hand-authored over the GENERATED model in fixtures/golden/
payment-port.lean — Checked unit = Generated ++ this file. The gateway is
PRD §27's own contract example ("a successful charge is counted exactly
once"); the clause needs call history, which the direct-value model does
not carry, so per CCR-EL-044 it lives HERE as an explicit ghost log and is
consumed only by handler-instantiation lemmas. Program theorems below carry
an EMPTY reliance footprint on the gateway where the property is structural
(bounds, decline propagation) — the handler could be anything.
-/

/-- The ghost log: how many successful charges `p` has in the history. -/
def chargedOnce (log : List (String × Nat)) (p : String) : Nat :=
  log.countP (fun q => q.1 = p)

/-- PRD §27's contract, ghost-log form (CCR-EL-044): appending a successful
charge for `p` to a history where `p` was uncharged raises the count to
exactly one. Handler-instantiation lemmas discharge this; program proofs
never mention `chargedOnce`. -/
def Gateway.Spec (gw : Gateway String) : Prop :=
  ∀ p a r log, gw.charge p a = Except.ok r → chargedOnce log p = 0 → chargedOnce (log ++ [(p, a)]) p = 1

/-- INV-PP-001 — charge bounds: a checkout issues 0 or 1 charges. -/
theorem checkout_charge_bounds
    (ports : Ports String) (id : String) (state : PaymentState) (amount : Nat)
    (r : PaymentOutcome) (hok : checkout ports id state amount = Except.ok r) :
    r.chargesIssued = 0 ∨ r.chargesIssued = 1 := by
  rw [checkout] at hok
  simp at hok
  split at hok
  · have h := Except.ok.inj hok
    subst h
    exact Or.inl rfl
  · split at hok
    · simp at hok
    · have h := Except.ok.inj hok
      subst h
      exact Or.inr rfl

/-- INV-PP-002 — decline propagation: a gateway decline aborts checkout with
the gateway's error verbatim (E-channel values flow op → program untouched). -/
theorem checkout_decline_propagates
    (ports : Ports String) (id : String) (state : PaymentState) (amount : Nat)
    (e : String) (hfresh : findReceipt state id = none)
    (hcharge : ports.gateway.charge id amount = Except.error e) :
    checkout ports id state amount = Except.error e := by
  simp [checkout, hfresh, hcharge]

/-- INV-PP-003 — receipt backed by gateway: a fresh successful checkout is
Charged and its receipt embeds the gateway's authorization code. -/
theorem checkout_receipt_backed
    (ports : Ports String) (id : String) (state : PaymentState) (amount : Nat)
    (res : GatewayResult)
    (hfresh : findReceipt state id = none)
    (hcharge : ports.gateway.charge id amount = Except.ok res)
    (r : PaymentOutcome) (hok : checkout ports id state amount = Except.ok r) :
    r._tag = "Charged" ∧ r.receipt = "R-" ++ res.authCode := by
  simp [checkout, hfresh, hcharge] at hok
  subst hok
  exact ⟨rfl, rfl⟩

/-- SVC-D7 stub — deterministic handler mirrored by the TS differential test. -/
def stubGateway : Gateway String :=
  { charge := fun _ _ => Except.ok { authCode := "AUTH-1" } }

def decliningGateway : Gateway String :=
  { charge := fun _ _ => Except.error "GatewayDeclined" }

/-- CCR-EL-044: the ghost-log clause is discharged as a THEOREM about the
stub — pure countP arithmetic, no program involvement. -/
theorem stubGateway_spec : Gateway.Spec stubGateway := by
  intro p a r log hcharge hzero
  simp only [chargedOnce, stubGateway, hcharge] at *
  rw [List.countP_append]
  have hsingle : ([(p, a)] : List (String × Nat)).countP (fun q => q.1 = p) = 1 := by
    simp
  omega

/-- The declined stub: checkout fails with the gateway's error verbatim. -/
theorem checkout_declined_stub :
    checkout { gateway := decliningGateway } "p1" { charges := [], payments := [] } 5 =
      Except.error "GatewayDeclined" := by
  simp [checkout, decliningGateway, findReceipt]

/-- The ok stub row: Charged, receipt embeds AUTH-1, exactly one charge. -/
theorem checkout_stub_charged :
    checkout { gateway := stubGateway } "p1" { charges := [], payments := [] } 5 =
      Except.ok { _tag := "Charged", state := { charges := [{ paymentId := "p1", receipt := "R-AUTH-1" }], payments := [{ paymentId := "p1", receipt := "R-AUTH-1" }] }, receipt := "R-AUTH-1", chargesIssued := 1 } := by
  simp [checkout, stubGateway, findReceipt]
  rfl
