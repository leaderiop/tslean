import TsLean
import TsLeanCorpus.Apps.AuthorizationService

/-!
# AuthorizationSafety — authorize succeeds only on a held grant (T-P5-04b)

Port of `proof/Proof/AuthorizationSafety.lean` (REQ-EL-003, BDD-S10..S13) to
the new pipeline. The theorems are stated over the EMITTED definition of
`authorize` in `fixtures/apps/authorization-service.ts`
(`lean/TsLeanCorpus/Apps/AuthorizationService.lean`) through the `TsLean`
facade only; the legacy `EL.AuthorizationService` model is not used.

`authorize` returns an `Effect<Execution, "AuthorizationDenied">`, emitted as
`JsResult ε (EffM Unit JsString Execution)`: building the effect is one
computation, running it on the services record `()` is the second. The legacy
deny path `Except.error "AuthorizationDenied"` is now the Effect adapter's
typed-failure channel, `.thrown (.fail "AuthorizationDenied")` (EL-COMP-011
§2), distinct from a defect (`.die`) and from leaving the model (`.model`).

`authorize_run` computes the run exactly, for every grants list, user and
permission; the three legacy theorems follow from it.
-/

namespace TsLeanProofs.AuthorizationSafety

open TsLean TsLeanCorpus.Apps.AuthorizationService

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

/-- Spec-side measure (BDD-S10's "holds"): some grant pairs the user with the
permission. -/
def holds (grants : List Record_Grant) (user permission : JsString) : Bool :=
  (grants.find? (fun g => (g.user == user) && (g.permission == permission))).isSome

/-- The exact meaning of `authorize`: building the effect succeeds, and its run
answers the execution when the grant is held and the typed denial otherwise. -/
theorem authorize_run {ε : Type} (grants : List Record_Grant) (user permission : JsString) :
    ∃ eff, run (authorize (ε := ε) grants user permission) = some (.ok eff) ∧
      run (eff ()) =
        if holds grants user permission then
          some (.ok ({ user := user, permission := permission } : Record_Execution))
        else some (.error (.thrown (.fail authorizationDenied))) := by
  refine ⟨_, rfl, ?_⟩
  unfold holds
  simp only [findM_pure_eq (fun g : Record_Grant => (g.user == user) && (g.permission == permission))]
  cases grants.find? (fun g => (g.user == user) && (g.permission == permission))
  · rfl
  · simp

/-- BDD-S12/S10 (legacy `authorize_success_implies_holds`): a successful
authorization implies the permission was held, for every grants list, user and
permission. -/
theorem authorize_success_implies_holds {ε : Type}
    (grants : List Record_Grant) (user permission : JsString)
    (eff : TsLean.Lib.Effect.EffM Unit JsString Record_Execution) (exec : Record_Execution)
    (he : run (authorize (ε := ε) grants user permission) = some (.ok eff))
    (hx : run (eff ()) = some (.ok exec)) :
    holds grants user permission = true := by
  obtain ⟨eff', h₁, h₂⟩ := authorize_run (ε := ε) grants user permission
  rw [he] at h₁
  cases h₁
  cases hh : holds grants user permission
  · rw [h₂, hh] at hx
    simp at hx
  · rfl

/-- BDD-S13 (legacy `authorize_revoked_denies`): an absent (revoked) grant
denies the next attempt, and the outcome is exactly the typed denial. -/
theorem authorize_revoked_denies {ε : Type}
    (grants : List Record_Grant) (user permission : JsString)
    (hr : holds grants user permission = false) :
    ∃ eff, run (authorize (ε := ε) grants user permission) = some (.ok eff) ∧
      run (eff ()) = some (.error (.thrown (.fail (JsString.ofUtf16 "AuthorizationDenied")))) := by
  obtain ⟨eff, h₁, h₂⟩ := authorize_run (ε := ε) grants user permission
  exact ⟨eff, h₁, by rw [h₂, hr]; rfl⟩

/-- BDD-S11 (legacy `authorize_denial_is_typed`): every fault the run can end
with is the typed `"AuthorizationDenied"` failure — never a defect, never a
model failure, never another error. -/
theorem authorize_denial_is_typed {ε : Type}
    (grants : List Record_Grant) (user permission : JsString)
    (eff : TsLean.Lib.Effect.EffM Unit JsString Record_Execution)
    (fault : JsFault (TsLean.Lib.Effect.EffFault JsString))
    (he : run (authorize (ε := ε) grants user permission) = some (.ok eff))
    (hx : run (eff ()) = some (.error fault)) :
    fault = .thrown (.fail (JsString.ofUtf16 "AuthorizationDenied")) := by
  obtain ⟨eff', h₁, h₂⟩ := authorize_run (ε := ε) grants user permission
  rw [he] at h₁
  cases h₁
  rw [h₂] at hx
  cases hh : holds grants user permission <;> simp [hh] at hx
  exact hx.symm

end TsLeanProofs.AuthorizationSafety
