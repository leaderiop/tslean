import TsLean
import TsLeanCorpus.Apps.DecisionsFailClosed

/-!
# DecisionsFailClosed — defaults deny, faults are not denials (T-P5-04b)

Port of `proof/Proof/DecisionsFailClosed.lean` (qadi INV-QD-007, INV-QD-006)
to the new pipeline. The theorems are stated over the EMITTED definitions of
`fixtures/apps/decisions-fail-closed.ts`
(`lean/TsLeanCorpus/Apps/DecisionsFailClosed.lean`) through the `TsLean`
facade only; the legacy `EL.DecisionsFailClosed` model is not used.

* INV-QD-007, defaults fail closed: `evaluate` allows only the `"admin"` role,
  and both default resolvers (`resolverNever`, `resolverAnonymous`) feed it a
  non-admin role, so the composed decision is `"Deny"` for every subject.
* INV-QD-006, failure is not denial: `resolveAttribute` returns an
  `Effect<string, "AttributeStoreOutage">`, emitted as
  `JsResult ε (EffM Unit JsString JsString)`. An outage ends the run in the
  typed-failure channel (`.thrown (.fail "AttributeStoreOutage")`), so it can
  never be read as any success value, a `"Deny"` decision included.
-/

namespace TsLeanProofs.DecisionsFailClosed

open TsLean TsLeanCorpus.Apps.DecisionsFailClosed

/-- The policy kernel (legacy `evaluate_denies_unless_admin`): any role other
than `"admin"` is denied — fail-closed is a property of the policy itself. -/
theorem evaluate_denies_unless_admin {ε : Type} (role : JsString)
    (h : role ≠ JsString.ofUtf16 "admin") :
    run (evaluate (ε := ε) role) = some (.ok (JsString.ofUtf16 "Deny")) := by
  have hb : (role == JsString.ofUtf16 "admin") = false := by simpa using h
  simp [evaluate, hb]

/-- INV-QD-007 (legacy `unwired_resolver_denies`): the unwired default
`RelationshipResolverNever` denies every subject. -/
theorem unwired_resolver_denies {ε : Type} (subject : JsString) :
    run (resolverNever (ε := ε) subject >>= evaluate) =
      some (.ok (JsString.ofUtf16 "Deny")) := by
  have hb : (JsString.ofUtf16 "Unknown" == JsString.ofUtf16 "admin") = false := by decide
  simp [resolverNever, evaluate, hb]

/-- INV-QD-007 (legacy `anonymous_default_denies`): the anonymous default
`CurrentSubjectAnonymous` denies every subject. -/
theorem anonymous_default_denies {ε : Type} (subject : JsString) :
    run (resolverAnonymous (ε := ε) subject >>= evaluate) =
      some (.ok (JsString.ofUtf16 "Deny")) := by
  have hb : (JsString.ofUtf16 "none" == JsString.ofUtf16 "admin") = false := by decide
  simp [resolverAnonymous, evaluate, hb]

/-- INV-QD-006 (legacy `outage_fails_typed`): an outage ends the run in the
typed-failure channel with `"AttributeStoreOutage"`, for every subject. -/
theorem outage_fails_typed {ε : Type} (subject : JsString) :
    ∃ eff, run (resolveAttribute (ε := ε) subject true) = some (.ok eff) ∧
      run (eff ()) =
        some (.error (.thrown (.fail (JsString.ofUtf16 "AttributeStoreOutage")))) :=
  ⟨_, rfl, rfl⟩

/-- INV-QD-006 (legacy `healthy_path_resolves`): without an outage the run
resolves `"Unknown"` on the success channel. -/
theorem healthy_path_resolves {ε : Type} (subject : JsString) :
    ∃ eff, run (resolveAttribute (ε := ε) subject false) = some (.ok eff) ∧
      run (eff ()) = some (.ok (JsString.ofUtf16 "Unknown")) :=
  ⟨_, rfl, rfl⟩

/-- INV-QD-006, the kernel (legacy `fault_is_not_denial`, strengthened from
the literal `"Deny"` to every success value): the outage run never presents as
a resolution, so no consumer can read a fault as `"Deny"`. -/
theorem fault_is_not_denial {ε : Type} (subject : JsString)
    (eff : TsLean.Lib.Effect.EffM Unit JsString JsString)
    (he : run (resolveAttribute (ε := ε) subject true) = some (.ok eff)) (d : JsString) :
    run (eff ()) ≠ some (.ok d) := by
  obtain ⟨eff', h₁, h₂⟩ := outage_fails_typed (ε := ε) subject
  rw [he] at h₁
  cases h₁
  rw [h₂]
  simp

end TsLeanProofs.DecisionsFailClosed
