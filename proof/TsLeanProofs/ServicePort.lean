import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.ServicePort

/-!
# ServicePort — the Database/Audit port contract, ported to the new model (T-P5-04a)

Port of the legacy `proof/Proof/ServicePort.lean` (CCR-EL-043/045) onto the
translated module `TsLeanCorpus.Apps.ServicePort` (`fixtures/apps/service-port.ts`).

**The new model of a port** (EL-COMP-011 §3, §5). A translated Effect function
`f : … → JsResult TslValue (EffM R E A)` is a JavaScript call that returns an
Effect value; the Effect value is a function of the services record `R` (one
field per `Context.Service` port). A port operation, such as
`Database.findUser`, is a field of the port's record whose value is again a
translated Effect function (its own services record is `Unit`). The legacy
model's `Except String A` became the `JsResult (EffFault E) A` carrier: typed
failures, defects (`EffFault.die`), model failures and divergence are distinct
outcomes, and every theorem below speaks only of a **successful** run
(`Ok`), so none of them is weakened by the extra outcomes.

The parametric discipline is unchanged: the program theorem consumes only the
port's contract (`Database.Spec`), never a concrete handler; the stubs are
discharged separately (the instantiation lemmas).

The observation helpers of this section (`Ok`, `runEff` and their rewriting
lemmas) are shared by the sibling ports of this task (`ClassServicePort`,
`PaymentPort`, `SignatureHistory`), which import this module.
-/

namespace TsLeanProofs.ServicePort

open TsLean TsLean.Lib.Effect

/-! ## Observing a successful run -/

/-- `x` terminates normally with the value `a`. -/
def Ok {ε α : Type} (x : JsResult ε α) (a : α) : Prop := TsLean.run x = some (.ok a)

/-- Run a translated Effect function's result against a services record: the
JavaScript call is lifted (a JavaScript exception becomes a defect), then the
Effect value runs on `r`. -/
def runEff {R E A : Type} (c : JsResult TslValue (EffM R E A)) (r : R) : JsResult (EffFault E) A :=
  liftJs c >>= fun m => m r

theorem ok_bind {ε α β : Type} (x : JsResult ε α) (f : α → JsResult ε β) (b : β) :
    Ok (x >>= f) b ↔ ∃ a, Ok x a ∧ Ok (f a) b := by
  unfold Ok
  rw [run_bind]
  generalize TsLean.run x = o
  rcases o with _ | (e | a) <;> simp [Option.bind]

/-- Stated with `exact`/`.1` in the proofs (not `simp`): the value type of a
translated function is the non-reducible `EffM`, which `simp` does not unfold
when it matches `pure`. -/
theorem ok_pure {ε α : Type} (a b : α) : Ok (pure a : JsResult ε α) b ↔ a = b := by
  simp [Ok]

theorem ok_liftJs {E α : Type} (c : JsResult TslValue α) (a : α) :
    Ok (liftJs c : JsResult (EffFault E) α) a ↔ Ok c a := by
  unfold Ok liftJs TsLean.run
  simp only [ExceptT.run_mk]
  generalize c.run = o
  rcases o with _ | ((v | m) | a') <;> simp [Option.bind]

theorem ok_embed {R R1 E E1 A : Type} (π : R → R1) (ι : E1 → E) (ea : EffM R1 E1 A) (r : R) (a : A) :
    Ok (embed π ι ea r) a ↔ Ok (ea (π r)) a := by
  unfold Ok embed TsLean.run
  simp only [ExceptT.run_mk]
  generalize (ea (π r)).run = o
  rcases o with _ | (((e | d) | m) | a') <;> simp [Option.bind]

theorem ok_fail {R E A : Type} (e : E) (r : R) (a : A) :
    Ok (fail e r : JsResult (EffFault E) A) a ↔ False := by
  simp [Ok, fail, throwEffect]

theorem ok_succeed {R E A : Type} (x : A) (r : R) (a : A) :
    Ok (succeed x r : JsResult (EffFault E) A) a ↔ x = a := by
  simp [Ok, succeed]

theorem ok_service {R E S : Type} (proj : R → S) (r : R) (s : S) :
    Ok (service proj r : JsResult (EffFault E) S) s ↔ proj r = s := by
  simp [Ok, service]

theorem ok_runEff {R E A : Type} (c : JsResult TslValue (EffM R E A)) (r : R) (a : A) :
    Ok (runEff c r) a ↔ ∃ m, Ok c m ∧ Ok (m r) a := by
  simp only [runEff, ok_bind, ok_liftJs]

/-- A translated Effect function whose JavaScript call returns `m` runs as `m`. -/
theorem ok_runEff_pure {R E A : Type} (m : EffM R E A) (r : R) (a : A) :
    Ok (runEff (pure m) r) a ↔ Ok (m r) a := by
  rw [ok_runEff]
  constructor
  · rintro ⟨m', hm', h⟩
    rw [(ok_pure _ _).1 hm']
    exact h
  · intro h
    exact ⟨m, (ok_pure _ _).2 rfl, h⟩

/-- `runEff` of a JavaScript call that returns the Effect value `m` (spelled as
the translator emits it: a function of the services record) is `m` run on the
record. A `simp` lemma for computing a run to its outcome. -/
theorem runEff_pure_fun {R E A : Type} (m : R → JsResult (EffFault E) A) (r : R) :
    runEff (R := R) (E := E) (A := A) (pure m : JsResult TslValue (R → JsResult (EffFault E) A)) r = m r :=
  rfl

/-! ## The program theorem -/

open TsLeanCorpus.Apps.ServicePort

-- Contract boundary: Contracts/database-port.json v1.0 — the Database port;
-- its clause is consumed by INV-SVC-001 and witnessed by stubDatabase_spec
-- (CCR-EL-045).

/-- The Database port contract (SVC-D4): a successful `findUser` answers a user
with the requested id. Hand-authored — the program proof consumes ONLY this,
never a concrete handler. -/
def Database.Spec (db : Record_DatabaseService) : Prop :=
  ∀ id u, Ok (runEff (db.findUser id) ()) u → u.id = id

/-- INV-SVC-001 — activate_returns_requested_user: a successful activation
returns the requested, active user. The first conjunct consumes only the
Database contract (the reliance footprint); the second comes from the program
logic alone (both `InactiveUser` branches are typed failures). The Audit port
is unconstrained. -/
theorem activate_returns_requested_user
    (svc : Record_ServicesAuditDatabaseᵤ002D5ba0254e660d)
    (hdb : Database.Spec svc.Database) (id : JsString) (u : Record_User)
    (hok : Ok (runEff (activate id) svc) u) :
    u.id = id ∧ u.active = true := by
  rw [activate] at hok
  have hok := (ok_runEff_pure _ _ _).1 hok
  simp only [ok_bind, ok_embed, ok_liftJs] at hok
  obtain ⟨m0, hX, u0, hu0, hrest⟩ := hok
  have hid : u0.id = id := hdb id u0 ((ok_runEff _ _ _).2 ⟨m0, hX, hu0⟩)
  cases hact : u0.active with
  | false =>
    simp only [hact, BEq.rfl, ↓reduceIte, ok_bind, ok_embed, ok_fail] at hrest
    simp at hrest
  | true =>
    simp only [hact, show (true == false) = false from rfl, Bool.false_eq_true, ↓reduceIte,
      ok_bind, ok_embed, ok_liftJs] at hrest
    obtain ⟨m1, _, s0, _, hlast⟩ := hrest
    cases s0 with
    | false =>
      simp only [BEq.rfl, ↓reduceIte, ok_bind, ok_embed, ok_fail] at hlast
      simp at hlast
    | true =>
      simp only [show (true == false) = false from rfl, Bool.false_eq_true, ↓reduceIte,
        ok_pure] at hlast
      subst hlast
      exact ⟨hid, hact⟩

/-! ## The differential stub (SVC-D7) and its instantiation lemma -/

/-- SVC-D7 differential stub — the deterministic handler the TS differential
test mirrors (`tests/differential/service-port.differential.test.ts`). -/
def stubDatabase : Record_DatabaseService :=
  { findUser := fun id => pure (succeed
      (if id = JsString.ofUtf16 "u1" then
        { id := JsString.ofUtf16 "u1", name := JsString.ofUtf16 "Ada", active := true }
      else if id = JsString.ofUtf16 "u2" then
        { id := JsString.ofUtf16 "u2", name := JsString.ofUtf16 "Bob", active := false }
      else { id := id, name := JsString.ofUtf16 "?", active := false })) }

def stubAudit : Record_AuditService :=
  { record := fun _ => pure (succeed true) }

def stubPorts : Record_ServicesAuditDatabaseᵤ002D5ba0254e660d :=
  { Audit := stubAudit, Database := stubDatabase }

theorem activate_stub_u1 :
    TsLean.run (runEff (activate (JsString.ofUtf16 "u1")) stubPorts) =
      some (.ok { id := JsString.ofUtf16 "u1", name := JsString.ofUtf16 "Ada", active := true }) := by
  rfl

theorem activate_stub_u2_inactive :
    TsLean.run (runEff (activate (JsString.ofUtf16 "u2")) stubPorts) =
      some (.error (.thrown (.fail (JsString.ofUtf16 "InactiveUser")))) := by
  rfl

theorem activate_stub_unknown_inactive :
    TsLean.run (runEff (activate (JsString.ofUtf16 "zz")) stubPorts) =
      some (.error (.thrown (.fail (JsString.ofUtf16 "InactiveUser")))) := by
  rfl

/-- The stub satisfies the contract — the instantiation lemma (Verus
discipline): discharging it separately never touches the generic proof. -/
theorem stubDatabase_spec : Database.Spec stubDatabase := by
  intro id u h
  have h := (ok_runEff_pure _ _ _).1 h
  have h := (ok_succeed _ _ _).1 h
  subst h
  split
  · next hid => exact hid.symm
  · split
    · next hid => exact hid.symm
    · rfl

end TsLeanProofs.ServicePort
