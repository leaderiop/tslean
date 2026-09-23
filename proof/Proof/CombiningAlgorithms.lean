/-!
# CombiningAlgorithms — proof obligations for the qadi combining algorithms
and subject-set batching (INV-QD-017, INV-QD-016)

Hand-authored proofs over the GENERATED model in
`fixtures/golden/combining-algorithms.lean`. Checked unit = Generated ++
this file — see `effect-lean check`.

INV-QD-017 (qadi/spec/invariants.md): a rule list stops at the first rule
that cannot be overridden — every combining algorithm has a stated stopping
condition and evaluation performs no work beyond it. The theorems state the
stopping conditions SYMBOLICALLY: both algorithms are proven blind to
everything after the deciding element (symbolic tails).

INV-QD-016: a batch decision is the decision made alone — the batch is the
pointwise map of the solo policy; the mutation "evaluate every element as
the first subject" is distinguished on a witness.
-/

open EL.CombiningAlgorithms

/-- INV-QD-017, FirstApplicable's stopping condition: with an applying rule
at the head, the walk decides with ITS effect and never consults the tail —
symbolic in the effect and the tail. -/
theorem first_applicable_stops_at_first (e : RuleEffect) (tail : List Rule) :
    firstApplicable ({ applies := true, effect := e } :: tail) = e := by
  simp [firstApplicable, List.find?_cons]

/-- INV-QD-017, DenyOverrides' stopping condition: with an applying Deny at
the head, the verdict is Deny regardless of everything after it — symbolic
tail. -/
theorem deny_overrides_stops_at_first_deny (tail : List Rule) :
    denyOverrides ({ applies := true, effect := "Deny" } :: tail) = "Deny" := by
  simp [denyOverrides, List.find?_cons]

/-- The fail-closed default carried into both algorithms: no applying rule
denies. -/
theorem no_applying_rule_denies :
    firstApplicable [] = "Deny" ∧ denyOverrides [] = "Deny" := by
  simp [firstApplicable, denyOverrides]

/-- INV-QD-017's cost-profile content as a witness: a Permit followed by an
applying Deny — FirstApplicable (the default, the cheap profile) permits;
DenyOverrides denies. The algorithms are different relations. -/
def permitRule : Rule := { applies := true, effect := "Permit" }
def denyRule : Rule := { applies := true, effect := "Deny" }

theorem algorithms_distinguish_permit_then_deny :
    firstApplicable [permitRule, denyRule] = "Permit"
      ∧ denyOverrides [permitRule, denyRule] = "Deny" := by
  simp [firstApplicable, denyOverrides, permitRule, denyRule, List.find?_cons]

/-- INV-QD-016, the per-element structure: the batch of a cons is the solo
decision of the head consed onto the batch of the tail. -/
theorem batch_cons_per_element (r : String) (rs : List String) :
    batchDecide (r :: rs) = soloDecision r :: batchDecide rs := by
  simp [batchDecide, List.map_cons]

/-- INV-QD-016, the mutation form: evaluating every element as the first
subject yields a different batch — "a grant nobody wrote" refuted on a
witness. -/
def adminRole : String := "admin"
def guestRole : String := "guest"

theorem batch_mutation_distinguished :
    batchDecide [adminRole, guestRole] = ["Permit", "Deny"]
      ∧ batchDecide [adminRole, guestRole]
          ≠ [soloDecision adminRole, soloDecision adminRole] := by
  simp [batchDecide, adminRole, guestRole, soloDecision, List.map_cons]

#print axioms first_applicable_stops_at_first
#print axioms deny_overrides_stops_at_first_deny
#print axioms no_applying_rule_denies
#print axioms algorithms_distinguish_permit_then_deny
#print axioms batch_cons_per_element
#print axioms batch_mutation_distinguished
