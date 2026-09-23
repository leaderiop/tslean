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
