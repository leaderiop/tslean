open EL.ServicePort

/-- The Database port contract (SVC-D4): findUser's ok-payload answers the
requested id. Hand-authored — the program proof consumes ONLY this, never a
concrete handler. -/
def Database.Spec (db : Database String) : Prop :=
  ∀ id u, db.findUser id = Except.ok u → u.id = id

/-- The Audit port contract: record's ok-payload is a Bool verdict (no
constraint beyond totality — the contract that matters for INV-SVC-001 is
the Database one). -/
def Audit.Spec (_audit : Audit String) : Prop := True

/-- INV-SVC-001 — activate_returns_requested_user: a successful activation
returns the requested, active user. The FIRST conjunct consumes only the
Database contract (the reliance footprint); the second comes from the
program logic alone. -/
theorem activate_returns_requested_user
    (ports : Ports String) (hdb : Database.Spec ports.database) (id : String)
    (u : User) (hok : activate ports id = Except.ok u) :
    u.id = id ∧ u.active = true := by
  rw [activate] at hok
  cases hfind : ports.database.findUser id with
  | error e =>
    rw [hfind] at hok
    simp at hok
  | ok u0 =>
    rw [hfind] at hok
    simp only [hfind] at hok
    have hspec : u0.id = id := hdb id u0 hfind
    by_cases hactive : u0.active = false
    · simp [hactive] at hok
    · rw [if_neg hactive] at hok
      cases hrec : ports.audit.record ("activated:" ++ toString u0.name) with
      | error e => rw [hrec] at hok; simp at hok
      | ok s0 =>
        simp only [hrec] at hok
        by_cases hs : s0 = false
        · simp [hs] at hok
        · simp only [if_neg hs] at hok
          have hu : u0 = u := Except.ok.inj hok
          subst hu
          cases hb : u0.active with
          | false => exact absurd hb hactive
          | true => exact ⟨hspec, rfl⟩

/-- SVC-D7 differential stub — the deterministic handler mirrored by the TS
differential test (tests/differential/service-port.differential.test.ts). -/
def stubDatabase : Database String :=
  { findUser := fun id =>
      if id = "u1" then Except.ok { id := "u1", name := "Ada", active := true }
      else if id = "u2" then Except.ok { id := "u2", name := "Bob", active := false }
      else Except.ok { id := id, name := "?", active := false } }

def stubAudit : Audit String :=
  { record := fun _ => Except.ok true }

def stubPorts : Ports String := { database := stubDatabase, audit := stubAudit }

theorem activate_stub_u1 :
    activate stubPorts "u1" = Except.ok { id := "u1", name := "Ada", active := true } := by
  simp [activate, stubPorts, stubDatabase, stubAudit]

theorem activate_stub_u2_inactive :
    activate stubPorts "u2" = Except.error "InactiveUser" := by
  simp [activate, stubPorts, stubDatabase, stubAudit]

theorem activate_stub_unknown_inactive :
    activate stubPorts "zz" = Except.error "InactiveUser" := by
  simp [activate, stubPorts, stubDatabase, stubAudit]

/-- The stub satisfies the contract — the instantiation lemma (Verus
discipline): discharging it separately never touches the generic proof. -/
theorem stubDatabase_spec : Database.Spec stubDatabase := by
  intro id u hf
  simp only [stubDatabase] at hf
  split at hf
  · next h =>
      subst h
      have hu := Except.ok.inj hf
      subst hu
      rfl
  · split at hf
    · next h =>
        subst h
        have hu := Except.ok.inj hf
        subst hu
        rfl
    · next h =>
        have hu := Except.ok.inj hf
        subst hu
        rfl
