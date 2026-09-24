/-!
# ClassServicePort — proof obligations for svc-0's class-form front door (CCR-EL-057)

Hand-authored proofs over the GENERATED model in `EL.ClassServicePort`
(fixtures/apps/class-service-port.ts). Mirrors `ServicePort.lean`'s
parametric-contract shape (CCR-EL-043) exactly — same `Ports` record, same
discipline (the program proof consumes only the port's own contract, never
a concrete handler) — because it IS the same infrastructure, reached
through the class-form declaration real qadi actually writes everywhere,
not the const-form the first svc-0 golden demonstrated.
-/

open EL.ClassServicePort

/-- The Directory port contract: `findUser`'s ok-payload answers the
requested id. Hand-authored — the program proof below consumes ONLY this. -/
def Directory.Spec (dir : Directory String) : Prop :=
  ∀ id u, dir.findUser id = Except.ok u → u.id = id

/-- `lookupName` is correct for ANY handler satisfying `Directory.Spec` —
a successful lookup's returned name really is the found user's own name,
and that user really does carry the requested id. Consumes only the port
contract and the program's own structure, never a concrete Directory. -/
theorem lookupName_matches_directory
    (ports : Ports String) (hdir : Directory.Spec ports.directory) (id : String)
    (name : String) (hok : lookupName ports id = Except.ok name) :
    ∃ u, ports.directory.findUser id = Except.ok u ∧ u.id = id ∧ u.name = name := by
  unfold lookupName at hok
  cases hfind : ports.directory.findUser id with
  | error e => rw [hfind] at hok; simp at hok
  | ok u =>
    rw [hfind] at hok
    simp only at hok
    exact ⟨u, rfl, hdir id u hfind, Except.ok.inj hok⟩

/-- A deterministic stub handler, mirrored by the TS differential test
(tests/differential/class-service-port.differential.test.ts). -/
def stubDirectory : Directory String :=
  { findUser := fun id => Except.ok { id := id, name := "Ada" } }

def stubPorts : Ports String := { directory := stubDirectory }

theorem lookupName_stub : lookupName stubPorts "u1" = Except.ok "Ada" := by
  simp [lookupName, stubPorts, stubDirectory]

/-- The stub satisfies the contract — the instantiation lemma (Verus
discipline): discharging it separately never touches the generic proof. -/
theorem stubDirectory_spec : Directory.Spec stubDirectory := by
  intro id u hf
  simp only [stubDirectory] at hf
  have hu := Except.ok.inj hf
  subst hu
  rfl
