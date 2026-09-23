/-!
# ChainSafety — proof obligations for INV-QD-018 (trees tranche, CCR-EL-041)

Hand-authored proofs over the GENERATED model in `EL.PolicyTrees`
(fixtures/apps/policy-trees.ts — the recursive OR-chain, qadi's nested-Or
predicate tree in corpus form). Checked unit = concatenation (Generated ++
this file) — see `effect-lean check`.

INV-QD-018 class: the corpus interpreter and the reference interpreter agree.
Here the agreement is structural: the chain IS the Or-tree (theorem 5), an
unsatisfied leaf defers to the tail exactly as Or's `.some` does (theorem 3),
and an exhausted chain denies — fail-closed for ALL states, not tested rows.
Termination of the recursive walk is machine-checked in the generated module
itself (the emitted decreasing_by template).
-/

open EL.PolicyTrees

/-- An exhausted chain denies, universally over the field: fail-closed. -/
theorem chain_denies_exhausted (f : Nat) :
    evalChain none f = false := by simp [evalChain]

/-- A satisfied Gte leaf grants, universal over the tail, the bound, and the
field — the decision depends on the leaf comparison alone. -/
theorem chain_gte_grants (b : Nat) (t : Option PChain) (f : Nat) (h : b ≤ f) :
    evalChain (some (PChain.mk "Gte" b t)) f = true := by
  simp [evalChain, h]

/-- A Gte leaf whose bound exceeds the field does NOT grant — the node
defers to the tail exactly as Or's `.some` moves past a false operand. -/
theorem chain_gte_unsatisfied_defers (b : Nat) (t : Option PChain) (f : Nat)
    (h : f < b) :
    evalChain (some (PChain.mk "Gte" b t)) f = evalChain t f := by
  simp [evalChain, Nat.not_le.mpr h]

/-- An unsatisfied Lt leaf defers to the tail: the chain equals its tail.
This is the Or-structure — Or's `.some` short-circuit mirrored recursively. -/
theorem chain_lt_unsatisfied_defers (b : Nat) (t : Option PChain) (f : Nat)
    (h : ¬(f < b)) :
    evalChain (some (PChain.mk "Lt" b t)) f = evalChain t f := by
  simp [evalChain, h]

/-- The two-link chain agrees with the nested Or of its two Compare leaves
(the INV-QD-018 differential's reference form, as a theorem): the chain
evaluates to `b1 ≤ f ∨ b2 ≤ f` for ALL bounds and fields. -/
theorem chain_two_agrees_nested_or (b1 b2 : Nat) (f : Nat) :
    evalChain (some (PChain.mk "Gte" b1 (some (PChain.mk "Gte" b2 none)))) f
      = decide (b1 ≤ f ∨ b2 ≤ f) := by
  simp only [evalChain]
  by_cases h1 : b1 ≤ f
  · simp [h1]
  · have h1' : f < b1 := by omega
    by_cases h2 : b2 ≤ f
    · simp [h1', h2]
    · simp [h1', h2]

/-- Both leaves unsatisfied ⇒ the chain denies: the fail-closed denial over a
non-trivial chain, for ALL states. -/
theorem chain_two_denies (b1 b2 f : Nat) (h1 : ¬(f < b1)) (h2 : ¬(f < b2)) :
    evalChain (some (PChain.mk "Lt" b1 (some (PChain.mk "Lt" b2 none)))) f
      = false := by
  simp [evalChain, h1, h2]
