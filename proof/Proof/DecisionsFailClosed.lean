/-!
# DecisionsFailClosed — proof obligations for the qadi default layers and
failure channel (INV-QD-007, INV-QD-006)

Hand-authored proofs over the GENERATED model in
`fixtures/golden/decisions-fail-closed.lean`. Checked unit = Generated ++
this file — see `effect-lean check`.

INV-QD-007 (qadi/spec/invariants.md): defaults fail closed — every default
layer denies rather than grants. RelationshipResolverNever returns "Unknown",
which matches neither policy branch; CurrentSubjectAnonymous holds no roles.
Forgetting to wire a resolver produces denials, which surface immediately in
testing; a default that granted would turn an omission into a silent breach.

INV-QD-006: failure is not denial — a broken lookup never presents as "not
authorized". Resolver failures propagate through the Effect error channel
(lowered to `Except.error`), so a denial and a fault remain distinguishable
at every layer.
-/

open EL.DecisionsFailClosed

/-- The policy kernel: any resolution that is not the admin role denies —
fail-closed is a property of the POLICY, not just of the defaults. -/
theorem evaluate_denies_unless_admin (role : String) (h : ¬(role = "admin")) :
    evaluate role = "Deny" := by
  simp [evaluate, h]

/-- INV-QD-007: the unwired default (RelationshipResolverNever) denies EVERY
subject — symbolic over the subject. -/
theorem unwired_resolver_denies (subject : String) :
    evaluate (resolverNever subject) = "Deny" := by
  simp [evaluate, resolverNever]

/-- INV-QD-007: the anonymous default (CurrentSubjectAnonymous) denies every
subject — symbolic over the subject. -/
theorem anonymous_default_denies (subject : String) :
    evaluate (resolverAnonymous subject) = "Deny" := by
  simp [evaluate, resolverAnonymous]

/-- INV-QD-006: the outage surfaces TYPED in the error channel — it never
returns a role-shaped value that could masquerade as a resolution. -/
theorem outage_fails_typed (subject : String) :
    resolveAttribute subject true = Except.error "AttributeStoreOutage" := by
  simp [resolveAttribute, attributeStoreOutage]

/-- INV-QD-006: the healthy path resolves on the success channel. -/
theorem healthy_path_resolves (subject : String) :
    resolveAttribute subject false = Except.ok "Unknown" := by
  simp [resolveAttribute]

/-- INV-QD-006, the kernel: a fault CANNOT present as a denial — the error
channel and the decision channel are distinct constructors of `Except`, so
no consumer can pattern-match a fault as "Deny" without crossing the
channel boundary explicitly. -/
theorem fault_is_not_denial :
    (Except.error "AttributeStoreOutage" : Except EvalError Decision) ≠ Except.ok "Deny" := by
  simp

#print axioms evaluate_denies_unless_admin
#print axioms unwired_resolver_denies
#print axioms anonymous_default_denies
#print axioms outage_fails_typed
#print axioms healthy_path_resolves
#print axioms fault_is_not_denial
