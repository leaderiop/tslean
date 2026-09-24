/-!
# PredicateTree — proof obligations for INV-QD-018/021 (predicate-tree tranche, CCR-EL-056)

Hand-authored proofs over the GENERATED model in `EL.PredicateTree`
(fixtures/apps/predicate-tree.ts — qadi's real `Predicate.ts` `And`/`Or`/
`Negate`/`Compare` shape, arbitrary-arity `predicates: ReadonlyArray<Predicate>`).
Checked unit = concatenation (Generated ++ this file).

This closes the gap `predicate-agreement.ts` (CCR-EL-039/040) named twice by
name and left open: "the general tree walk needs recursive corpus functions
— recorded as the dialect's ELIR/1 candidate". `predicate-agreement.ts`'s
`All2`/`Any2`/`Negate` proved agreement only at the fixed 2-ary shape; every
result here is universal over an ARBITRARY-length `children` list, matching
what real qadi's `And`/`Or` actually accept.

Two well-founded-recursion gotchas, found only against the real generated
code (not by reasoning about the source): `simp [evalTree]`/`simp [explainTree]`
loop (the auto-generated `.eq_1` equation lemma is not simp-safe for a
non-structural def) — `unfold` is the safe single-step alternative, called
once per level for a concrete multi-level witness. And for the GENERAL
(non-concrete) results, a plain `unfold` unfolds every occurrence in the
goal, including inside the RHS's own `∀`/`∃` binder — `conv => lhs; unfold
evalTree; simp` scopes the unfolding to the LHS only, which every
`eval_*_general` result uses.

`evalTreeDirect` (CCR-EL-059) closes the gap this file originally left open:
recursing DIRECTLY inside `.every()`/`.some()` over `children` — no
intermediate `.map()` — matching real qadi's own `dispatchPredicate` And/Or
shape exactly. A spike found the naive Lean termination goal for that shape
carries NO membership hypothesis at all (`sizeOf c < sizeOf self` with
nothing relating `c` to `self.children`); `List.attach` fixes this by
carrying the membership proof inside each element's own subtype
(`{x // x ∈ l}`), so the emitter now rewrites such a call site to
`self.children.attach.all/any (fun p => f p.1 ...)` before emission. The
proofs below use the exact same `unfold`/`conv => lhs; unfold; simp`
discipline as `evalTree`'s own — `simp` alone resolves the `.attach.all`/
`.attach.any` wrapper back to the natural `∀ c ∈ children, …`/`∃ c ∈
children, …` reading with no extra lemmas needed (core Lean already carries
the necessary attach/map simp set).
-/

open EL.PredicateTree

/-- `True` always grants. -/
theorem eval_true (field : Nat) :
    evalTree (PNode.mk "true" "" 0 []) field = true := by
  unfold evalTree
  simp

/-- `False` never grants. -/
theorem eval_false (field : Nat) :
    evalTree (PNode.mk "false" "" 0 []) field = false := by
  unfold evalTree
  simp

/-- An empty `And` grants — vacuous truth, matching real qadi's
`predicates.every(...)` on `[]`. -/
theorem eval_and_nil (field : Nat) :
    evalTree (PNode.mk "and" "" 0 []) field = true := by
  unfold evalTree
  simp

/-- An empty `Or` denies — the mirror vacuous case, matching real qadi's
`predicates.some(...)` on `[]`. -/
theorem eval_or_nil (field : Nat) :
    evalTree (PNode.mk "or" "" 0 []) field = false := by
  unfold evalTree
  simp

/-- The actual INV-QD-018 generalization: `And` grants iff EVERY child does,
for a `children` list of ANY length — not just the fixed pair
`predicate-agreement.ts`'s `All2` covered. -/
theorem eval_and_general (children : List PNode) (field : Nat) :
    evalTree (PNode.mk "and" "" 0 children) field = true
      ↔ ∀ c ∈ children, evalTree c field = true := by
  conv => lhs; unfold evalTree; simp

/-- `Or` grants iff SOME child does, for a `children` list of any length. -/
theorem eval_or_general (children : List PNode) (field : Nat) :
    evalTree (PNode.mk "or" "" 0 children) field = true
      ↔ ∃ c ∈ children, evalTree c field = true := by
  conv => lhs; unfold evalTree; simp

/-- `Negate` grants iff no child does — stated over `children` generally
(the corpus's single-child convention: a well-formed `negate` node's list
holds exactly one element, but the theorem holds regardless of length,
which is the honest structural fact rather than one this proof assumes). -/
theorem eval_negate_general (children : List PNode) (field : Nat) :
    evalTree (PNode.mk "negate" "" 0 children) field = true
      ↔ ¬(∃ c ∈ children, evalTree c field = true) := by
  conv => lhs; unfold evalTree; simp
  simp only [not_exists, not_and, Bool.not_eq_true]

/-- INV-QD-021's totality promise, generalized: no tree renders to an empty
fragment list — the node's own fragment (`own`) is always a singleton, so
the concatenation with its children's fragments can never be `[]`, for a
tree of ANY shape or depth, not the three fixed shapes
`predicate-agreement.ts` covered. -/
theorem explain_nonempty (self : PNode) : explainTree self ≠ [] := by
  unfold explainTree
  split <;> simp

/-- A concrete two-leaf `And` witness: the fragment list is the node's own
tag followed by both children's, in order — `explainTree` actually computes
through real recursion, not just rewrites symbolically. -/
theorem explain_and_witness :
    let a := PNode.mk "compare" "Eq" 1 []
    let b := PNode.mk "compare" "Gte" 2 []
    let node := PNode.mk "and" "" 0 [a, b]
    explainTree node = ["and", "Eq", "Gte"] := by
  unfold explainTree
  unfold explainTree
  unfold explainTree
  simp

/-- A concrete four-child `And` witness — the recursion actually walks and
folds over FOUR children (not just the fixed-2 shape), granting when every
one is satisfied and denying the moment one is not. -/
theorem eval_four_way_and :
    let a := PNode.mk "compare" "Gte" 3 []
    let b := PNode.mk "compare" "Lt" 10 []
    let c := PNode.mk "compare" "Neq" 5 []
    let d := PNode.mk "true" "" 0 []
    evalTree (PNode.mk "and" "" 0 [a, b, c, d]) 7 = true
      ∧ evalTree (PNode.mk "and" "" 0 [a, b, c, d]) 5 = false := by
  constructor
  · unfold evalTree
    unfold evalTree
    unfold evalTree
    unfold evalTree
    unfold evalTree
    simp
  · unfold evalTree
    unfold evalTree
    unfold evalTree
    unfold evalTree
    unfold evalTree
    simp

/-- `evalTreeDirect`'s own true/nil base cases — same shape as `evalTree`'s,
different definition underneath. -/
theorem evalDirect_true (field : Nat) :
    evalTreeDirect (PNode.mk "true" "" 0 []) field = true := by
  unfold evalTreeDirect
  simp

theorem evalDirect_and_nil (field : Nat) :
    evalTreeDirect (PNode.mk "and" "" 0 []) field = true := by
  unfold evalTreeDirect
  simp

theorem evalDirect_or_nil (field : Nat) :
    evalTreeDirect (PNode.mk "or" "" 0 []) field = false := by
  unfold evalTreeDirect
  simp

/-- CCR-EL-059's load-bearing result: `And` over the DIRECT `.every()`
recursion grants iff every child does, for a `children` list of ANY
length — the same INV-QD-018 generalization `eval_and_general` proves for
the `.map`-then-`.every` route, now also proven for the shape real qadi's
`dispatchPredicate` actually uses. -/
theorem evalDirect_and_general (children : List PNode) (field : Nat) :
    evalTreeDirect (PNode.mk "and" "" 0 children) field = true
      ↔ ∀ c ∈ children, evalTreeDirect c field = true := by
  conv => lhs; unfold evalTreeDirect; simp

theorem evalDirect_or_general (children : List PNode) (field : Nat) :
    evalTreeDirect (PNode.mk "or" "" 0 children) field = true
      ↔ ∃ c ∈ children, evalTreeDirect c field = true := by
  conv => lhs; unfold evalTreeDirect; simp

theorem evalDirect_negate_general (children : List PNode) (field : Nat) :
    evalTreeDirect (PNode.mk "negate" "" 0 children) field = true
      ↔ ¬(∃ c ∈ children, evalTreeDirect c field = true) := by
  conv => lhs; unfold evalTreeDirect; simp
  simp only [not_exists, not_and, Bool.not_eq_true]

/-- A concrete TWO-LEVEL-DEEP witness (`and(or(compare Eq 1, compare Gte
5), true)`) — the attach-based recursion actually walks nested trees, not
just one level. -/
theorem evalDirect_nested_witness :
    let leaf1 := PNode.mk "compare" "Eq" 1 []
    let leaf2 := PNode.mk "compare" "Gte" 5 []
    let orNode := PNode.mk "or" "" 0 [leaf1, leaf2]
    let node := PNode.mk "and" "" 0 [orNode, PNode.mk "true" "" 0 []]
    evalTreeDirect node 5 = true ∧ evalTreeDirect node 0 = false := by
  constructor
  · unfold evalTreeDirect
    unfold evalTreeDirect
    unfold evalTreeDirect
    unfold evalTreeDirect
    simp
  · unfold evalTreeDirect
    unfold evalTreeDirect
    unfold evalTreeDirect
    unfold evalTreeDirect
    simp
