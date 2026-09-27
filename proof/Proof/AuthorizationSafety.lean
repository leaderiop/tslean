/-!
# AuthorizationSafety — proof obligations for REQ-EL-003 (BDD-S10..S13)

Hand-authored proofs over the GENERATED model in
`fixtures/golden/authorization-service.lean`.
Checked unit = concatenation (Generated ++ this file) — see `effect-lean check`:

    effect-lean check fixtures/apps/authorization-service.ts \
      --proof proof/Proof/AuthorizationSafety.lean

S10/S12 shape: `authorize` succeeds ONLY for a (user, permission) pair present
in the grants — for ALL grants lists, users, and permissions (the reachable
state space), not tested rows. The deny path is the extracted E channel:
`Except.error "AuthorizationDenied"` — the ONLY error the model can produce
(S11, typed denial). Purity of the dialect (no writes, no throws) carries the
S11 "no side effect is recorded" clause structurally.
-/

open EL.AuthorizationService

/-- Spec-side measure (BDD-S10's "holds"): the user holds the permission. -/
def holds (grants : List Grant) (user permission : String) : Bool :=
  (grants.find? (fun g => (g.user = user ∧ g.permission = permission))).isSome

/-- BDD-S12/S10: successful authorization implies the permission was held —
universal over grants, users, permissions. -/
theorem authorize_success_implies_holds
    (grants : List Grant) (user permission : String) (exec : Execution) :
    authorize grants user permission = Except.ok exec →
      holds grants user permission = true := by
  unfold authorize holds
  cases hfind : (grants).find? (fun g => ((g.user = user) ∧ (g.permission = permission))) with
  | none =>
    intro h
    simp [hfind] at h
  | some hit =>
    intro _
    rfl

/-- BDD-S13: a revoked (absent) grant denies the next attempt — the outcome
is exactly the typed denial. -/
theorem authorize_revoked_denies
    (grants : List Grant) (user permission : String) :
    holds grants user permission = false →
      authorize grants user permission = Except.error "AuthorizationDenied" := by
  unfold authorize holds
  cases hfind : (grants).find? (fun g => ((g.user = user) ∧ (g.permission = permission))) with
  | none =>
    intro _
    rfl
  | some hit =>
    intro h
    simp [hfind] at h

/-- BDD-S11: denial is explicit and typed — the only error the model can
produce is "AuthorizationDenied". -/
theorem authorize_denial_is_typed
    (grants : List Grant) (user permission : String) (e : String)
    (h : authorize grants user permission = Except.error e) :
    e = "AuthorizationDenied" := by
  unfold authorize at h
  cases hfind : (grants).find? (fun g => ((g.user = user) ∧ (g.permission = permission))) with
  | none =>
    rw [hfind] at h
    simpa [authorizationDenied] using h.symm
  | some hit =>
    rw [hfind] at h
    simp at h

#print axioms authorize_success_implies_holds
#print axioms authorize_revoked_denies
#print axioms authorize_denial_is_typed
