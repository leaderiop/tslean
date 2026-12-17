import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.ClassServicePort
import TsLeanProofs.ServicePort

/-!
# ClassServicePort — svc-0's class-form front door, ported to the new model (T-P5-04a)

Port of the legacy `proof/Proof/ClassServicePort.lean` (CCR-EL-057) onto the
translated module `TsLeanCorpus.Apps.ClassServicePort`
(`fixtures/apps/class-service-port.ts`). The class form
`class Directory extends Context.Service<…>()("qadi/Directory")` makes the
services record carry the port under its key `qadi/Directory`, and the static
accessor `Directory.findUser` is translated as its own Effect function
(`«Directory.findUser»`) that reads the port and calls its operation.

Same discipline as `ServicePort` (and the same observation helpers, `Ok` and
`runEff`): the program theorem consumes only the port's own contract, never a
concrete handler.
-/

namespace TsLeanProofs.ClassServicePort

open TsLean TsLean.Lib.Effect TsLeanProofs.ServicePort TsLeanCorpus.Apps.ClassServicePort

/-- The Directory port contract: a successful `findUser` answers a user with the
requested id. Hand-authored — the program proof below consumes ONLY this. -/
def Directory.Spec (dir : Record_DirectoryShape) : Prop :=
  ∀ id u, Ok (runEff (dir.findUser id) ()) u → u.id = id

/-- `lookupName` is correct for ANY handler satisfying `Directory.Spec`: a
successful lookup's returned name is the found user's own name, and that user
carries the requested id. The lookup goes through the static accessor
`Directory.findUser`, which reads the port from the services record. -/
theorem lookupName_matches_directory
    (svc : Record_ServicesQadi_Directoryᵤ002D4831b4de3c9d)
    (hdir : Directory.Spec svc.«qadi/Directory») (id name : JsString)
    (hok : Ok (runEff (lookupName id) svc) name) :
    ∃ u, Ok (runEff (svc.«qadi/Directory».findUser id) ()) u ∧ u.id = id ∧ u.name = name := by
  rw [lookupName] at hok
  have hok := (ok_runEff_pure _ _ _).1 hok
  simp only [ok_bind, ok_liftJs, «Directory.findUser», ok_pure, exists_eq_left', flatMapM,
    ok_embed, ok_service] at hok
  obtain ⟨u, ⟨m, hX, hm⟩, hname⟩ := hok
  have hrun : Ok (runEff (svc.«qadi/Directory».findUser id) ()) u := (ok_runEff _ _ _).2 ⟨m, hX, hm⟩
  exact ⟨u, hrun, hdir id u hrun, hname⟩

/-- A deterministic stub handler, mirrored by the TS differential test
(`tests/differential/class-service-port.differential.test.ts`). -/
def stubDirectory : Record_DirectoryShape :=
  { findUser := fun id => pure (succeed { id := id, name := JsString.ofUtf16 "Ada" }) }

def stubPorts : Record_ServicesQadi_Directoryᵤ002D4831b4de3c9d :=
  { «qadi/Directory» := stubDirectory }

theorem lookupName_stub :
    TsLean.run (runEff (lookupName (JsString.ofUtf16 "u1")) stubPorts) =
      some (.ok (JsString.ofUtf16 "Ada")) := by
  rfl

/-- The stub satisfies the contract — the instantiation lemma (Verus
discipline): discharging it separately never touches the generic proof. -/
theorem stubDirectory_spec : Directory.Spec stubDirectory := by
  intro id u h
  have h := (ok_runEff_pure _ _ _).1 h
  have h := (ok_succeed _ _ _).1 h
  subst h
  rfl

end TsLeanProofs.ClassServicePort
