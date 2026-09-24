/-!
# PredicateAgreement — proof obligations for INV-QD-018 (the predicate and
the evaluator admit exactly the same rows)

Hand-authored proofs over the GENERATED model in
`fixtures/golden/predicate-agreement.lean`. Checked unit = Generated ++
this file — see `effect-lean check`.

INV-QD-018: a predicate admits exactly the rows the evaluator allows. The
compile (matcher -> row filter) is the identity on semantics at the leaf —
`compile_leaf_agrees` is `rfl` after unfolding, which is the strongest form
of agreement there is — and the leaf agreement lifts through the And/Or/
Negate compositions because they mirror each other structurally.

Honest scope: proven at the leaf and the binary/negate compositions; the
general tree walk needs recursive corpus functions (the dialect's ELIR/1
candidate, recorded in CCR-EL-039).
-/

open EL.PredicateAgreement

/-- INV-QD-018, the leaf kernel: the compile preserves the matcher on every
field value — after unfolding, the two interpreters are the same comparison. -/
theorem compile_leaf_agrees (op : CompareOp) (bound field : Nat) :
    runFilter (compileLeaf { op := op, bound := bound }) field
      = evalMatcher { op := op, bound := bound } field := by
  unfold compileLeaf runFilter evalMatcher
  rfl

/-- INV-QD-018, conjunction: the compiled All2 agrees with the evaluator's
All2 — the leaf agreement lifts through the composition. -/
theorem all2_agrees (p q : Compare) (field : Nat) :
    runAll2 (compileLeaf p) (compileLeaf q) field = evalAll2 p q field := by
  have h1 : runFilter (compileLeaf p) field = evalMatcher p field :=
    compile_leaf_agrees ..
  have h2 : runFilter (compileLeaf q) field = evalMatcher q field :=
    compile_leaf_agrees ..
  unfold runAll2 evalAll2
  rw [h1, h2]

/-- INV-QD-018, disjunction: the compiled Any2 agrees with the evaluator's
Any2. -/
theorem any2_agrees (p q : Compare) (field : Nat) :
    runAny2 (compileLeaf p) (compileLeaf q) field = evalAny2 p q field := by
  have h1 : runFilter (compileLeaf p) field = evalMatcher p field :=
    compile_leaf_agrees ..
  have h2 : runFilter (compileLeaf q) field = evalMatcher q field :=
    compile_leaf_agrees ..
  unfold runAny2 evalAny2
  rw [h1, h2]

/-- INV-QD-018, negation: the compiled Negate agrees with the evaluator's
Negate. -/
theorem negate_agrees (p : Compare) (field : Nat) :
    runNegate (compileLeaf p) field = evalNegate p field := by
  have h1 : runFilter (compileLeaf p) field = evalMatcher p field :=
    compile_leaf_agrees ..
  unfold runNegate evalNegate
  rw [h1]

#print axioms compile_leaf_agrees
#print axioms all2_agrees
#print axioms any2_agrees
#print axioms negate_agrees

section Explanation

/-- INV-QD-021, the node-count correspondence: the All2 explanation has
exactly one fragment per policy node — the composite + its two leaves. A
silently dropped child would break this count while the prose still
rendered fluently. -/
theorem all2_explains_every_node (p q : Compare) :
    List.length (explainAll2 p q) = 3 := by
  simp [explainAll2, explainCompare]

/-- Same correspondence for Any2. -/
theorem any2_explains_every_node (p q : Compare) :
    List.length (explainAny2 p q) = 3 := by
  simp [explainAny2, explainCompare]

/-- Same correspondence for Negate: the Negate node plus its inner. -/
theorem negate_explains_every_node (p : Compare) :
    List.length (explainNegate p) = 2 := by
  simp [explainNegate, explainCompare]

/-- INV-QD-021, totality: the explanations are non-empty — no error channel,
no services, no `undefined` in the fragment stream (the fragments are
literals plus Nat rendering, and the node shape carries no Options). -/
theorem explanations_nonempty (p q : Compare) :
    explainAll2 p q ≠ [] ∧ explainAny2 p q ≠ [] ∧ explainNegate p ≠ [] := by
  simp [explainAll2, explainAny2, explainNegate, explainCompare]

end Explanation

#print axioms all2_explains_every_node
#print axioms any2_explains_every_node
#print axioms negate_explains_every_node
#print axioms explanations_nonempty

/-! ## INV-QD-021, prose safety: the fragments' content as string theorems

The CCR-EL-040 structural argument (fragments are literals plus Nat
renderings, so no `undefined` can leak) is now machine-checked: every
rendered fragment is a nonempty string, for every node shape. The proof is
the membership-decomposition — a fragment is literally the tag, the compare
sentence for the left node, or for the right node — each closed by the
string-append nonemptiness lemma pattern (`append_left_ne_nil`, the Core
string-lemma candidate recorded in CCR-EL-040, inlined as `by simp`). -/

theorem explainCompare_frag_nonempty (c : Compare) :
    ("Compare " ++ toString c.op ++ " " ++ toString c.bound) ≠ "" := by
  simp

theorem explainAll2_fragments_nonempty (p q : Compare) :
    ∀ f, f ∈ explainAll2 p q → f ≠ "" := by
  intro f hf
  simp [explainAll2, explainCompare] at hf
  rcases hf with rfl | rfl | rfl <;> simp

theorem explainAny2_fragments_nonempty (p q : Compare) :
    ∀ f, f ∈ explainAny2 p q → f ≠ "" := by
  intro f hf
  simp [explainAny2, explainCompare] at hf
  rcases hf with rfl | rfl | rfl <;> simp

theorem explainNegate_fragments_nonempty (p q : Compare) :
    ∀ f, f ∈ explainNegate p → f ≠ "" := by
  intro f hf
  simp [explainNegate, explainCompare] at hf
  rcases hf with rfl | rfl <;> simp
