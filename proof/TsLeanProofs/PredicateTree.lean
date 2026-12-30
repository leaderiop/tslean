import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.PredicateTree

/-!
# PredicateTree — proofs over the GENERATED corpus (T-P2-11j)

Theorems about the emitted `TsLeanCorpus.Apps.PredicateTree.evalTree`,
`evalTreeDirect` and `explainTree` (INV-QD-018/021;
fixtures/apps/predicate-tree.ts): qadi's real `Predicate.ts`
`And`/`Or`/`Negate`/`Compare` shape with an arbitrary-arity `children` list.

## What is emitted (read first)

* `Record_PNode {tag op : JsString, bound : JsNum, children : List Record_PNode}`
  is a nominal self-recursive structure.  Every node kind and comparison
  operator is an ordinary string FIELD; each statement reads it from the field
  value (`n.tag = JsString.ofUtf16 "and"`), never from a Lean type.
* `evalTree`, `evalTreeDirect`, `explainTree` are `partial_fixpoint` functions
  over `JsResult ε _`, generic in the fault type `ε`.  Lean exposes only the
  unfolding equation.  Everything below is derived from it and from structural
  induction over the finite tree (`pnode_ind`).  A Lean `Record_PNode` is a
  finite tree, so the walks terminate on it (`evalTree_outcome`,
  `explain_total`); a cyclic JS object graph is not a Lean value and is out of
  the model.
* `evalTree` is the EAGER shape `children.map(recurse)` then `.every`/`.some`
  (`TsLean.Array.mapM` then `everyM`/`someM`): a fault in ANY child, even one
  after a deciding child, faults the node.  `evalTreeDirect` is the shape of
  qadi's `dispatchPredicate`: recursion directly inside `.every`/`.some`
  (`everyM`/`someM`), which SHORT-CIRCUITS left to right.
* All array callbacks are the interpreted monadic Array facade
  (`TsLean.Array.mapM/everyM/someM/flat`): NO hypothesis about an external is
  needed; this module calls no `ext_*`.
* Comparisons are `JsNum.strictEq/ge/lt`: NaN gives `false` (`Neq` therefore
  GRANTS on NaN), and two erased `frac`s (or a `frac` against an int) fail the
  model with `nonIntegral`, the only failure of these functions.  No
  trichotomy/`omega` on `JsNum`; integer witnesses carry the `.int` shape.

## Divergences from the legacy theorems (details in the T-P2-11j report)

* P1: the legacy functions were total over `Nat`; the emitted ones return
  `JsResult`, so `or`/`negate` statements are qualified by "no child faults"
  (`eval_or_general`: an `or` whose LATER child faults faults, even after a
  granting child, `eval_or_eager_fault_witness`).
* P2: `evalTreeDirect` `or`/`and` short-circuit, so the legacy
  `∃ c ∈ children` reading needs the totality premise for `or`
  (`evalDirect_or_general`), while `and` needs none
  (`evalDirect_and_general`); the exact prefix characterisation is
  `evalDirect_or_true_iff` (`evalDirect_or_fault_witness`).
* P3: `negate` grants iff EVERY child is `pure false` (a faulting child makes
  the node fault), which equals the legacy `¬∃ child grants` under totality.
* P4: an unknown `op` on a `compare` node falls to the final `<` row; an
  unknown `tag` denies.  Both are recorded (`evalTree_compare_other`,
  `evalTree_unknown`).
-/

namespace TsLeanProofs.PredicateTree

open TsLean TsLean.Spec TsLeanCorpus.Apps.PredicateTree

attribute [local simp] TsLean.Spec.pure_inj

/-! ## Structural induction over the tree -/

/-- Structural induction over `Record_PNode` (children are a nested `List`, so
induct on `sizeOf`). -/
theorem pnode_ind (P : Record_PNode → Prop)
    (h : ∀ n : Record_PNode, (∀ c ∈ n.children, P c) → P n) : ∀ n, P n := by
  suffices key : ∀ k (n : Record_PNode), sizeOf n < k → P n from
    fun n => key _ n (Nat.lt_succ_self _)
  intro k
  induction k with
  | zero => intro n hn; omega
  | succ k ih =>
    intro n hn
    apply h
    intro c hc
    apply ih
    have : sizeOf c < sizeOf n.children := List.sizeOf_lt_of_mem hc
    cases n with
    | mk tag op bound children => simp at hn this ⊢; omega

/-! ## `JsResult` / Array-facade helpers -/

theorem beq_dec (a b : JsString) : (a == b) = decide (a = b) := by
  by_cases h : a = b <;> simp [h]

/-- `mapM` of callbacks that all return `pure (g x)` returns `xs.map g`. -/
theorem mapM_pure_of {ε α β : Type} (f : α → JsResult ε β) (g : α → β) :
    ∀ xs : List α, (∀ x ∈ xs, f x = pure (g x)) →
      TsLean.Array.mapM f xs = pure (xs.map g) := by
  intro xs
  induction xs with
  | nil => intro _; rfl
  | cons x xs ih =>
    intro h
    simp only [TsLean.Array.mapM, h x (List.mem_cons_self ..), pure_bind,
      ih (fun y hy => h y (List.mem_cons_of_mem _ hy)), List.map_cons]

/-- If `mapM` returned a list, every callback returned the matching element. -/
theorem mapM_pure_mem {ε α β : Type} (f : α → JsResult ε β) :
    ∀ (xs : List α) (ys : List β), TsLean.Array.mapM f xs = pure ys →
      ∀ x ∈ xs, ∃ y ∈ ys, f x = pure y := by
  intro xs ys h
  have hp := TsLean.Spec.mapM_eq_pure f xs ys h
  clear h
  induction hp with
  | nil => intro x hx; cases hx
  | cons hab _ ih =>
    intro x hx
    rcases List.mem_cons.1 hx with rfl | hx
    · exact ⟨_, List.mem_cons_self .., hab⟩
    · obtain ⟨y, hy, hfy⟩ := ih _ hx
      exact ⟨y, List.mem_cons_of_mem _ hy, hfy⟩

/-- `everyM` of an ok-pure callback is `List.all`. -/
theorem everyM_pure {ε α : Type} (q : α → Bool) (xs : List α) :
    TsLean.Array.everyM (fun x => (pure (q x) : JsResult ε Bool)) xs = pure (xs.all q) := by
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    simp only [TsLean.Array.everyM, pure_bind, List.all_cons]
    cases q x <;> simp [ih]

theorem everyM_pure_id {ε : Type} (xs : List Bool) :
    TsLean.Array.everyM (fun r => (pure r : JsResult ε Bool)) xs = pure (xs.all fun r => r) :=
  everyM_pure (fun r => r) xs

/-- `someM` of an ok-pure callback is `List.any`. -/
theorem someM_pure {ε α : Type} (q : α → Bool) (xs : List α) :
    TsLean.Array.someM (fun x => (pure (q x) : JsResult ε Bool)) xs = pure (xs.any q) := by
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    simp only [TsLean.Array.someM, pure_bind, List.any_cons]
    cases q x <;> simp [ih]

/-- `everyM p xs` grants exactly when every callback grants (a fault or a
`false` before the end makes it not `pure true`). -/
theorem everyM_eq_true {ε α : Type} (p : α → JsResult ε Bool) :
    ∀ xs : List α, TsLean.Array.everyM p xs = pure true ↔ ∀ x ∈ xs, p x = pure true := by
  intro xs
  induction xs with
  | nil => simp [TsLean.Array.everyM]
  | cons x xs ih =>
    simp only [TsLean.Array.everyM, List.mem_cons, forall_eq_or_imp]
    constructor
    · intro h
      obtain ⟨ok, hok, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
      cases ok
      · simp at h2
      · exact ⟨hok, ih.1 (by simpa using h2)⟩
    · rintro ⟨h1, h2⟩
      rw [h1, pure_bind]; simpa using ih.2 h2

/-- `someM p xs` returns `false` exactly when every callback returns `false`. -/
theorem someM_eq_false {ε α : Type} (p : α → JsResult ε Bool) :
    ∀ xs : List α, TsLean.Array.someM p xs = pure false ↔ ∀ x ∈ xs, p x = pure false := by
  intro xs
  induction xs with
  | nil => simp [TsLean.Array.someM]
  | cons x xs ih =>
    simp only [TsLean.Array.someM, List.mem_cons, forall_eq_or_imp]
    constructor
    · intro h
      obtain ⟨hit, hh, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
      cases hit
      · exact ⟨hh, ih.1 (by simpa using h2)⟩
      · simp at h2
    · rintro ⟨h1, h2⟩
      rw [h1, pure_bind]; simpa using ih.2 h2

/-- `someM p xs` grants exactly at its first `true`: every callback before it
returned `false` (a fault before it faults the whole call). -/
theorem someM_eq_true {ε α : Type} (p : α → JsResult ε Bool) :
    ∀ xs : List α, TsLean.Array.someM p xs = pure true ↔
      ∃ (l1 : List α) (x : α) (l2 : List α), xs = l1 ++ x :: l2 ∧
        (∀ y ∈ l1, p y = pure false) ∧ p x = pure true := by
  intro xs
  induction xs with
  | nil => simp [TsLean.Array.someM]
  | cons x xs ih =>
    constructor
    · intro h
      simp only [TsLean.Array.someM] at h
      obtain ⟨hit, hh, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
      cases hit
      · obtain ⟨l1, y, l2, hxs, h1, h3⟩ := ih.1 (by simpa using h2)
        exact ⟨x :: l1, y, l2, by simp [hxs], by
          intro z hz
          rcases List.mem_cons.1 hz with rfl | hz
          · exact hh
          · exact h1 z hz, h3⟩
      · exact ⟨[], x, xs, rfl, by simp, hh⟩
    · rintro ⟨l1, y, l2, hxs, h1, h3⟩
      cases l1 with
      | nil =>
        simp at hxs
        obtain ⟨rfl, rfl⟩ := hxs
        simp [TsLean.Array.someM, h3]
      | cons z l1 =>
        simp at hxs
        obtain ⟨rfl, hxs⟩ := hxs
        have hz := h1 _ (List.mem_cons_self ..)
        simp only [TsLean.Array.someM, hz, pure_bind, Bool.false_eq_true, ite_false]
        exact ih.2 ⟨l1, y, l2, hxs, fun w hw => h1 w (List.mem_cons_of_mem _ hw), h3⟩

theorem someM_pure_id {ε : Type} (xs : List Bool) :
    TsLean.Array.someM (fun r => (pure r : JsResult ε Bool)) xs = pure (xs.any fun r => r) :=
  someM_pure (fun r => r) xs

/-- If every callback outcome is `pure b` or the fault `e`, so is `mapM`. -/
theorem mapM_outcome {ε α β : Type} (f : α → JsResult ε β) (e : ModelError) :
    ∀ xs : List α, (∀ x ∈ xs, (∃ b, f x = pure b) ∨ f x = failModel e) →
      (∃ ys, TsLean.Array.mapM f xs = pure ys) ∨ TsLean.Array.mapM f xs = failModel e := by
  intro xs
  induction xs with
  | nil => intro _; exact Or.inl ⟨[], rfl⟩
  | cons x xs ih =>
    intro h
    have ih' := ih (fun y hy => h y (List.mem_cons_of_mem _ hy))
    rcases h x (List.mem_cons_self ..) with ⟨b, hb⟩ | hf
    · simp only [TsLean.Array.mapM, hb, pure_bind]
      rcases ih' with ⟨ys, hys⟩ | hf
      · left; exact ⟨b :: ys, by simp [hys]⟩
      · right; simp [hf]; rfl
    · right; simp only [TsLean.Array.mapM, hf]; rfl

theorem everyM_outcome {ε α : Type} (p : α → JsResult ε Bool) (e : ModelError) :
    ∀ xs : List α, (∀ x ∈ xs, (∃ b, p x = pure b) ∨ p x = failModel e) →
      (∃ b, TsLean.Array.everyM p xs = pure b) ∨ TsLean.Array.everyM p xs = failModel e := by
  intro xs
  induction xs with
  | nil => intro _; exact Or.inl ⟨true, rfl⟩
  | cons x xs ih =>
    intro h
    have ih' := ih (fun y hy => h y (List.mem_cons_of_mem _ hy))
    rcases h x (List.mem_cons_self ..) with ⟨b, hb⟩ | hf
    · simp only [TsLean.Array.everyM, hb, pure_bind]
      cases b
      · exact Or.inl ⟨false, rfl⟩
      · simpa using ih'
    · right; simp only [TsLean.Array.everyM, hf]; rfl

theorem someM_outcome {ε α : Type} (p : α → JsResult ε Bool) (e : ModelError) :
    ∀ xs : List α, (∀ x ∈ xs, (∃ b, p x = pure b) ∨ p x = failModel e) →
      (∃ b, TsLean.Array.someM p xs = pure b) ∨ TsLean.Array.someM p xs = failModel e := by
  intro xs
  induction xs with
  | nil => intro _; exact Or.inl ⟨false, rfl⟩
  | cons x xs ih =>
    intro h
    have ih' := ih (fun y hy => h y (List.mem_cons_of_mem _ hy))
    rcases h x (List.mem_cons_self ..) with ⟨b, hb⟩ | hf
    · simp only [TsLean.Array.someM, hb, pure_bind]
      cases b
      · simpa using ih'
      · exact Or.inl ⟨true, rfl⟩
    · right; simp only [TsLean.Array.someM, hf]; rfl

/-! ## `evalTree`: one equation per tag (tag read from the field value) -/

theorem evalTree_true {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "true") :
    (evalTree n f : JsResult ε Bool) = pure true := by
  rw [evalTree]; simp [h]

theorem evalTree_false {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "false") :
    (evalTree n f : JsResult ε Bool) = pure false := by
  rw [evalTree]; simp +decide [h, beq_dec]

/-- `compare Eq`: JS `bound === field`. -/
theorem evalTree_compare_eq {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "compare") (hop : n.op = JsString.ofUtf16 "Eq") :
    (evalTree n f : JsResult ε Bool) = JsNum.strictEq n.bound f := by
  rw [evalTree]; simp +decide [h, hop, beq_dec]

/-- `compare Neq`: JS `bound !== field` (NaN grants). -/
theorem evalTree_compare_neq {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "compare") (hop : n.op = JsString.ofUtf16 "Neq") :
    (evalTree n f : JsResult ε Bool)
      = (JsNum.strictEq n.bound f >>= fun b => pure (!b)) := by
  rw [evalTree]; simp +decide [h, hop, beq_dec]

/-- `compare Gte`: JS `field >= bound`. -/
theorem evalTree_compare_gte {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "compare") (hop : n.op = JsString.ofUtf16 "Gte") :
    (evalTree n f : JsResult ε Bool) = JsNum.ge f n.bound := by
  rw [evalTree]; simp +decide [h, hop, beq_dec]

/-- Any other `op` falls to the final row: JS `field < bound` (P4). -/
theorem evalTree_compare_other {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "compare") (h1 : n.op ≠ JsString.ofUtf16 "Eq")
    (h2 : n.op ≠ JsString.ofUtf16 "Neq") (h3 : n.op ≠ JsString.ofUtf16 "Gte") :
    (evalTree n f : JsResult ε Bool) = JsNum.lt f n.bound := by
  rw [evalTree]; simp +decide [h, h1, h2, h3, beq_dec]

/-- `and`: map every child first (eager), then `every`. -/
theorem evalTree_and {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "and") :
    (evalTree n f : JsResult ε Bool)
      = (TsLean.Array.mapM (fun c => evalTree c f) n.children >>= fun rs =>
          pure (rs.all fun r => r)) := by
  rw [evalTree]
  simp +decide [h, beq_dec, everyM_pure_id, bind_pure_comp]

/-- `or`: map every child first (eager), then `some`. -/
theorem evalTree_or {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "or") :
    (evalTree n f : JsResult ε Bool)
      = (TsLean.Array.mapM (fun c => evalTree c f) n.children >>= fun rs =>
          pure (rs.any fun r => r)) := by
  rw [evalTree]
  simp +decide [h, beq_dec, someM_pure_id, bind_pure_comp]

/-- `negate`: map every child, then `!some` (the legacy single-child convention
is not enforced: any number of children). -/
theorem evalTree_negate {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "negate") :
    (evalTree n f : JsResult ε Bool)
      = (TsLean.Array.mapM (fun c => evalTree c f) n.children >>= fun rs =>
          pure (!(rs.any fun r => r))) := by
  rw [evalTree]
  simp +decide [h, beq_dec, someM_pure_id, bind_pure_comp]
  rw [← bind_pure_comp]
  congr 1
  funext rs
  by_cases hm : true ∈ rs <;> simp [hm]

/-- Any other tag denies. -/
theorem evalTree_unknown {ε : Type} (n : Record_PNode) (f : JsNum)
    (h1 : n.tag ≠ JsString.ofUtf16 "true") (h2 : n.tag ≠ JsString.ofUtf16 "false")
    (h3 : n.tag ≠ JsString.ofUtf16 "compare") (h4 : n.tag ≠ JsString.ofUtf16 "and")
    (h5 : n.tag ≠ JsString.ofUtf16 "or") (h6 : n.tag ≠ JsString.ofUtf16 "negate") :
    (evalTree n f : JsResult ε Bool) = pure false := by
  rw [evalTree]; simp [h1, h2, h3, h4, h5, h6, beq_dec]

/-! ## `evalTreeDirect`: one equation per tag -/

theorem evalTreeDirect_true {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "true") :
    (evalTreeDirect n f : JsResult ε Bool) = pure true := by
  rw [evalTreeDirect]; simp [h]

theorem evalTreeDirect_false {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "false") :
    (evalTreeDirect n f : JsResult ε Bool) = pure false := by
  rw [evalTreeDirect]; simp +decide [h, beq_dec]

theorem evalTreeDirect_compare_eq {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "compare") (hop : n.op = JsString.ofUtf16 "Eq") :
    (evalTreeDirect n f : JsResult ε Bool) = JsNum.strictEq n.bound f := by
  rw [evalTreeDirect]; simp +decide [h, hop, beq_dec]

theorem evalTreeDirect_compare_neq {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "compare") (hop : n.op = JsString.ofUtf16 "Neq") :
    (evalTreeDirect n f : JsResult ε Bool)
      = (JsNum.strictEq n.bound f >>= fun b => pure (!b)) := by
  rw [evalTreeDirect]; simp +decide [h, hop, beq_dec]

theorem evalTreeDirect_compare_gte {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "compare") (hop : n.op = JsString.ofUtf16 "Gte") :
    (evalTreeDirect n f : JsResult ε Bool) = JsNum.ge f n.bound := by
  rw [evalTreeDirect]; simp +decide [h, hop, beq_dec]

theorem evalTreeDirect_compare_other {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "compare") (h1 : n.op ≠ JsString.ofUtf16 "Eq")
    (h2 : n.op ≠ JsString.ofUtf16 "Neq") (h3 : n.op ≠ JsString.ofUtf16 "Gte") :
    (evalTreeDirect n f : JsResult ε Bool) = JsNum.lt f n.bound := by
  rw [evalTreeDirect]; simp +decide [h, h1, h2, h3, beq_dec]

/-- `and`: recursion directly inside `.every` (short-circuits). -/
theorem evalTreeDirect_and {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "and") :
    (evalTreeDirect n f : JsResult ε Bool)
      = TsLean.Array.everyM (fun c => evalTreeDirect c f) n.children := by
  rw [evalTreeDirect]; simp +decide [h, beq_dec]

/-- `or`: recursion directly inside `.some` (short-circuits). -/
theorem evalTreeDirect_or {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "or") :
    (evalTreeDirect n f : JsResult ε Bool)
      = TsLean.Array.someM (fun c => evalTreeDirect c f) n.children := by
  rw [evalTreeDirect]; simp +decide [h, beq_dec]

/-- `negate`: `!some`, short-circuiting on the first granting child. -/
theorem evalTreeDirect_negate {ε : Type} (n : Record_PNode) (f : JsNum)
    (h : n.tag = JsString.ofUtf16 "negate") :
    (evalTreeDirect n f : JsResult ε Bool)
      = (TsLean.Array.someM (fun c => evalTreeDirect c f) n.children >>= fun b => pure (!b)) := by
  rw [evalTreeDirect]
  simp +decide [h, beq_dec, bind_pure_comp]
  rw [← bind_pure_comp]
  congr 1
  funext b
  cases b <;> simp

theorem evalTreeDirect_unknown {ε : Type} (n : Record_PNode) (f : JsNum)
    (h1 : n.tag ≠ JsString.ofUtf16 "true") (h2 : n.tag ≠ JsString.ofUtf16 "false")
    (h3 : n.tag ≠ JsString.ofUtf16 "compare") (h4 : n.tag ≠ JsString.ofUtf16 "and")
    (h5 : n.tag ≠ JsString.ofUtf16 "or") (h6 : n.tag ≠ JsString.ofUtf16 "negate") :
    (evalTreeDirect n f : JsResult ε Bool) = pure false := by
  rw [evalTreeDirect]; simp [h1, h2, h3, h4, h5, h6, beq_dec]

/-! ## `explainTree` -/

/-- The node's own fragment: the operator for a `compare`, else the tag. -/
def fragment (n : Record_PNode) : List JsString :=
  if n.tag = JsString.ofUtf16 "compare" then [n.op] else [n.tag]

theorem explainTree_eq {ε : Type} (n : Record_PNode) :
    (explainTree n : JsResult ε (List JsString))
      = (TsLean.Array.mapM (fun c => explainTree c) n.children >>= fun fs =>
          pure (fragment n ++ fs.flatten)) := by
  rw [explainTree]
  simp [fragment, beq_dec, TsLean.Array.flat, TsLean.List.ofArray, bind_pure_comp]

/-! ## Legacy theorems: leaves and empty nodes -/

/-- Node constructor with the legacy field order (`tag op bound children`). -/
abbrev node (tag op : String) (bound : JsNum) (children : List Record_PNode) : Record_PNode :=
  { tag := JsString.ofUtf16 tag, op := JsString.ofUtf16 op, bound := bound, children := children }

/-- `True` always grants (legacy `eval_true`). -/
theorem eval_true {ε : Type} (field : JsNum) :
    (evalTree (node "true" "" (.int 0) []) field : JsResult ε Bool) = pure true :=
  evalTree_true _ _ rfl

/-- `False` never grants (legacy `eval_false`). -/
theorem eval_false {ε : Type} (field : JsNum) :
    (evalTree (node "false" "" (.int 0) []) field : JsResult ε Bool) = pure false :=
  evalTree_false _ _ rfl

/-- An empty `And` grants: vacuous truth (legacy `eval_and_nil`). -/
theorem eval_and_nil {ε : Type} (field : JsNum) :
    (evalTree (node "and" "" (.int 0) []) field : JsResult ε Bool) = pure true := by
  rw [evalTree_and _ _ rfl]; rfl

/-- An empty `Or` denies (legacy `eval_or_nil`). -/
theorem eval_or_nil {ε : Type} (field : JsNum) :
    (evalTree (node "or" "" (.int 0) []) field : JsResult ε Bool) = pure false := by
  rw [evalTree_or _ _ rfl]; rfl

/-- An empty `Negate` grants (`!some` of nothing). -/
theorem eval_negate_nil {ε : Type} (field : JsNum) :
    (evalTree (node "negate" "" (.int 0) []) field : JsResult ε Bool) = pure true := by
  rw [evalTree_negate _ _ rfl]; rfl

/-! ## Legacy theorems: `evalTree` over an arbitrary child list -/

/-- INV-QD-018: `And` grants iff EVERY child does, for any number of children
(legacy `eval_and_general`).  Exact, no premise: a faulting child makes the
node not `pure true`, as it does on the left. -/
theorem eval_and_general {ε : Type} (children : List Record_PNode) (field : JsNum) :
    (evalTree (node "and" "" (.int 0) children) field : JsResult ε Bool) = pure true
      ↔ ∀ c ∈ children, (evalTree c field : JsResult ε Bool) = pure true := by
  rw [evalTree_and _ _ rfl]
  constructor
  · intro h
    obtain ⟨rs, hrs, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
    have hall : rs.all (fun r => r) = true := Spec.pure_inj.1 h2
    intro c hc
    obtain ⟨r, hr, hcr⟩ := mapM_pure_mem _ _ _ hrs c hc
    have : r = true := by simpa [List.all_eq_true] using (List.all_eq_true.1 hall) r hr
    rw [hcr, this]
  · intro h
    have hm := mapM_pure_of (fun c => (evalTree c field : JsResult ε Bool)) (fun _ => true) children h
    show (TsLean.Array.mapM _ children >>= _) = _
    rw [hm, pure_bind]
    simp

/-- Exact `Or` (eager): grants iff no child faults AND some child grants.
A fault in a LATER child faults the whole node even after a granting child
(`eval_or_eager_fault_witness`). -/
theorem eval_or_true_iff {ε : Type} (children : List Record_PNode) (field : JsNum) :
    (evalTree (node "or" "" (.int 0) children) field : JsResult ε Bool) = pure true
      ↔ (∀ c ∈ children, ∃ b, (evalTree c field : JsResult ε Bool) = pure b) ∧
        ∃ c ∈ children, (evalTree c field : JsResult ε Bool) = pure true := by
  rw [evalTree_or _ _ rfl]
  constructor
  · intro h
    obtain ⟨rs, hrs, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
    have hany : rs.any (fun r => r) = true := Spec.pure_inj.1 h2
    refine ⟨fun c hc => ?_, ?_⟩
    · obtain ⟨r, _, hcr⟩ := mapM_pure_mem _ _ _ hrs c hc
      exact ⟨r, hcr⟩
    · obtain ⟨r, hr, hrt⟩ := List.any_eq_true.1 hany
      have hpw := TsLean.Spec.mapM_eq_pure (fun c => (evalTree c field : JsResult ε Bool))
        children rs hrs
      clear hrs h h2 hany
      induction hpw with
      | nil => cases hr
      | cons hab _ ih =>
        rcases List.mem_cons.1 hr with rfl | hr
        · exact ⟨_, List.mem_cons_self .., by rw [hab, hrt]⟩
        · obtain ⟨c, hc, hc2⟩ := ih hr
          exact ⟨c, List.mem_cons_of_mem _ hc, hc2⟩
  · rintro ⟨htot, c, hc, hct⟩
    obtain ⟨ys, hys⟩ := TsLean.Spec.mapM_total (fun c => (evalTree c field : JsResult ε Bool)) children htot
    show (TsLean.Array.mapM _ children >>= _) = _
    rw [hys, pure_bind]
    have hpw := TsLean.Spec.mapM_eq_pure _ _ _ hys
    clear hys
    simp only [Spec.pure_inj]
    rw [List.any_eq_true]
    induction hpw with
    | nil => cases hc
    | cons hab _ ih =>
      rcases List.mem_cons.1 hc with rfl | hc
      · exact ⟨_, List.mem_cons_self .., by
          have := hab.symm.trans hct
          simpa using Spec.pure_inj.1 this⟩
      · obtain ⟨r, hr, hrt⟩ := ih (fun c hc => htot c (List.mem_cons_of_mem _ hc)) hc
        exact ⟨r, List.mem_cons_of_mem _ hr, hrt⟩

/-- INV-QD-018: `Or` grants iff SOME child does (legacy `eval_or_general`),
under the premise that no child faults (satisfiable: leaves over `.int`
operands; see `eval_or_general_premise_witness`).  Without the premise the
statement is false (`eval_or_eager_fault_witness`). -/
theorem eval_or_general {ε : Type} (children : List Record_PNode) (field : JsNum)
    (htot : ∀ c ∈ children, ∃ b, (evalTree c field : JsResult ε Bool) = pure b) :
    (evalTree (node "or" "" (.int 0) children) field : JsResult ε Bool) = pure true
      ↔ ∃ c ∈ children, (evalTree c field : JsResult ε Bool) = pure true := by
  rw [eval_or_true_iff]
  exact ⟨fun h => h.2, fun h => ⟨htot, h⟩⟩

/-- Exact `Negate` (eager): grants iff EVERY child evaluates to `false`
(a faulting child makes the node fault, P3). -/
theorem eval_negate_true_iff {ε : Type} (children : List Record_PNode) (field : JsNum) :
    (evalTree (node "negate" "" (.int 0) children) field : JsResult ε Bool) = pure true
      ↔ ∀ c ∈ children, (evalTree c field : JsResult ε Bool) = pure false := by
  rw [evalTree_negate _ _ rfl]
  constructor
  · intro h
    obtain ⟨rs, hrs, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
    have hany : (!(rs.any fun r => r)) = true := Spec.pure_inj.1 h2
    intro c hc
    obtain ⟨r, hr, hcr⟩ := mapM_pure_mem _ _ _ hrs c hc
    have : r = false := by
      cases r
      · rfl
      · exfalso
        have : rs.any (fun r => r) = true := List.any_eq_true.2 ⟨true, hr, rfl⟩
        simp [this] at hany
    rw [hcr, this]
  · intro h
    have hm := mapM_pure_of (fun c => (evalTree c field : JsResult ε Bool)) (fun _ => false) children h
    show (TsLean.Array.mapM _ children >>= _) = _
    rw [hm, pure_bind]
    simp

/-- `Negate` grants iff no child does (legacy `eval_negate_general`), under
the premise that no child faults. -/
theorem eval_negate_general {ε : Type} (children : List Record_PNode) (field : JsNum)
    (htot : ∀ c ∈ children, ∃ b, (evalTree c field : JsResult ε Bool) = pure b) :
    (evalTree (node "negate" "" (.int 0) children) field : JsResult ε Bool) = pure true
      ↔ ¬ (∃ c ∈ children, (evalTree c field : JsResult ε Bool) = pure true) := by
  rw [eval_negate_true_iff]
  constructor
  · rintro h ⟨c, hc, hct⟩
    have := h c hc
    rw [hct] at this
    simpa using Spec.pure_inj.1 this
  · intro h c hc
    obtain ⟨b, hb⟩ := htot c hc
    cases b
    · exact hb
    · exact absurd ⟨c, hc, hb⟩ h

/-! ## Legacy theorems: `evalTreeDirect` -/

theorem evalDirect_true {ε : Type} (field : JsNum) :
    (evalTreeDirect (node "true" "" (.int 0) []) field : JsResult ε Bool) = pure true :=
  evalTreeDirect_true _ _ rfl

theorem evalDirect_and_nil {ε : Type} (field : JsNum) :
    (evalTreeDirect (node "and" "" (.int 0) []) field : JsResult ε Bool) = pure true := by
  rw [evalTreeDirect_and _ _ rfl]; rfl

theorem evalDirect_or_nil {ε : Type} (field : JsNum) :
    (evalTreeDirect (node "or" "" (.int 0) []) field : JsResult ε Bool) = pure false := by
  rw [evalTreeDirect_or _ _ rfl]; rfl

/-- CCR-EL-059's load-bearing result: `And` over the DIRECT `.every()`
recursion grants iff every child does, for any number of children (legacy
`evalDirect_and_general`); exact, no premise. -/
theorem evalDirect_and_general {ε : Type} (children : List Record_PNode) (field : JsNum) :
    (evalTreeDirect (node "and" "" (.int 0) children) field : JsResult ε Bool) = pure true
      ↔ ∀ c ∈ children, (evalTreeDirect c field : JsResult ε Bool) = pure true := by
  rw [evalTreeDirect_and _ _ rfl]
  exact everyM_eq_true _ children

/-- Exact `Or` (short-circuit): grants iff a child grants and every child
BEFORE it evaluated to `false` (a fault before the first grant faults, a fault
after it is never reached, P2). -/
theorem evalDirect_or_true_iff {ε : Type} (children : List Record_PNode) (field : JsNum) :
    (evalTreeDirect (node "or" "" (.int 0) children) field : JsResult ε Bool) = pure true
      ↔ ∃ (l1 : List Record_PNode) (c : Record_PNode) (l2 : List Record_PNode),
          children = l1 ++ c :: l2 ∧
          (∀ y ∈ l1, (evalTreeDirect y field : JsResult ε Bool) = pure false) ∧
          (evalTreeDirect c field : JsResult ε Bool) = pure true := by
  rw [evalTreeDirect_or _ _ rfl]
  exact someM_eq_true _ children

/-- With total callbacks `someM` grants iff some callback grants. -/
theorem someM_eq_true_of_total {ε α : Type} (p : α → JsResult ε Bool) :
    ∀ xs : List α, (∀ x ∈ xs, ∃ b, p x = pure b) →
      (TsLean.Array.someM p xs = pure true ↔ ∃ x ∈ xs, p x = pure true) := by
  intro xs
  induction xs with
  | nil => intro _; simp [TsLean.Array.someM]
  | cons x xs ih =>
    intro htot
    obtain ⟨b, hb⟩ := htot x (List.mem_cons_self ..)
    have ih' := ih (fun y hy => htot y (List.mem_cons_of_mem _ hy))
    cases b
    · simp only [TsLean.Array.someM, hb, pure_bind, Bool.false_eq_true, ite_false, ih',
        List.mem_cons, exists_eq_or_imp]
      constructor
      · intro h; exact Or.inr h
      · rintro (h | h)
        · simp at h
        · exact h
    · simp only [TsLean.Array.someM, hb, pure_bind, ite_true, true_iff]
      exact ⟨x, List.mem_cons_self .., hb⟩

/-- `Or` grants iff SOME child does (legacy `evalDirect_or_general`), under the
premise that no child faults. -/
theorem evalDirect_or_general {ε : Type} (children : List Record_PNode) (field : JsNum)
    (htot : ∀ c ∈ children, ∃ b, (evalTreeDirect c field : JsResult ε Bool) = pure b) :
    (evalTreeDirect (node "or" "" (.int 0) children) field : JsResult ε Bool) = pure true
      ↔ ∃ c ∈ children, (evalTreeDirect c field : JsResult ε Bool) = pure true := by
  rw [evalTreeDirect_or _ _ rfl]
  exact someM_eq_true_of_total _ children htot

/-- Exact `Negate` (short-circuit): grants iff every child evaluates to
`false`. -/
theorem evalDirect_negate_true_iff {ε : Type} (children : List Record_PNode) (field : JsNum) :
    (evalTreeDirect (node "negate" "" (.int 0) children) field : JsResult ε Bool) = pure true
      ↔ ∀ c ∈ children, (evalTreeDirect c field : JsResult ε Bool) = pure false := by
  rw [evalTreeDirect_negate _ _ rfl, ← someM_eq_false]
  constructor
  · intro h
    obtain ⟨b, hb, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
    have : b = false := by
      cases b
      · rfl
      · simp at h2
    rw [hb, this]
  · intro h
    rw [h]; rfl

/-- `Negate` grants iff no child does (legacy `evalDirect_negate_general`),
under the premise that no child faults. -/
theorem evalDirect_negate_general {ε : Type} (children : List Record_PNode) (field : JsNum)
    (htot : ∀ c ∈ children, ∃ b, (evalTreeDirect c field : JsResult ε Bool) = pure b) :
    (evalTreeDirect (node "negate" "" (.int 0) children) field : JsResult ε Bool) = pure true
      ↔ ¬ (∃ c ∈ children, (evalTreeDirect c field : JsResult ε Bool) = pure true) := by
  rw [evalDirect_negate_true_iff]
  constructor
  · rintro h ⟨c, hc, hct⟩
    have := h c hc
    rw [hct] at this
    simpa using Spec.pure_inj.1 this
  · intro h c hc
    obtain ⟨b, hb⟩ := htot c hc
    cases b
    · exact hb
    · exact absurd ⟨c, hc, hb⟩ h

/-! ## `explainTree` -/

theorem fragment_ne_nil (n : Record_PNode) : fragment n ≠ [] := by
  unfold fragment; split <;> simp

/-- A childless node explains itself with its own fragment. -/
theorem explainTree_leaf {ε : Type} (n : Record_PNode) (h : n.children = []) :
    (explainTree n : JsResult ε (List JsString)) = pure (fragment n) := by
  rw [explainTree_eq, h]; simp [TsLean.Array.mapM]

/-- INV-QD-021's totality promise, generalised: on a tree of ANY shape or depth
`explainTree` never faults and never returns the empty list — the node's own
fragment is a singleton (legacy `explain_nonempty`; the legacy `≠ []` is over a
`List`, here it is stated for the `JsResult` value). -/
theorem explain_total {ε : Type} :
    ∀ n : Record_PNode, ∃ fs : List JsString,
      (explainTree n : JsResult ε (List JsString)) = pure fs ∧ fs ≠ [] := by
  apply pnode_ind
  intro n ih
  obtain ⟨ys, hys⟩ := TsLean.Spec.mapM_total (fun c => (explainTree c : JsResult ε (List JsString)))
    n.children (fun c hc => by obtain ⟨fs, h, _⟩ := ih c hc; exact ⟨fs, h⟩)
  refine ⟨fragment n ++ ys.flatten, ?_, ?_⟩
  · rw [explainTree_eq, hys]; rfl
  · intro h
    exact fragment_ne_nil n (List.append_eq_nil_iff.1 h).1

/-- Legacy `explain_nonempty` in the exact form: the explanation is a
non-empty list. -/
theorem explain_nonempty {ε : Type} (n : Record_PNode) :
    ∃ fs : List JsString, (explainTree n : JsResult ε (List JsString)) = pure fs ∧ fs ≠ [] :=
  explain_total n

/-- A concrete two-leaf `And` witness (legacy `explain_and_witness`): the
fragments are the node's own tag followed by both children's, in order. -/
theorem explain_and_witness {ε : Type} :
    let a := node "compare" "Eq" (.int 1) []
    let b := node "compare" "Gte" (.int 2) []
    (explainTree (node "and" "" (.int 0) [a, b]) : JsResult ε (List JsString))
      = pure [JsString.ofUtf16 "and", JsString.ofUtf16 "Eq", JsString.ofUtf16 "Gte"] := by
  intro a b
  have ha : (explainTree a : JsResult ε (List JsString)) = pure [JsString.ofUtf16 "Eq"] := by
    rw [explainTree_leaf a rfl]; simp [a, fragment]
  have hb : (explainTree b : JsResult ε (List JsString)) = pure [JsString.ofUtf16 "Gte"] := by
    rw [explainTree_leaf b rfl]; simp [b, fragment]
  rw [explainTree_eq]
  simp only [node, TsLean.Array.mapM, ha, hb, pure_bind]
  simp +decide [fragment]

/-! ## Concrete witnesses (legacy) -/

private theorem op_lt_ne_eq : JsString.ofUtf16 "Lt" ≠ JsString.ofUtf16 "Eq" := by decide
private theorem op_lt_ne_neq : JsString.ofUtf16 "Lt" ≠ JsString.ofUtf16 "Neq" := by decide
private theorem op_lt_ne_gte : JsString.ofUtf16 "Lt" ≠ JsString.ofUtf16 "Gte" := by decide

/-- A concrete four-child `And` witness (legacy `eval_four_way_and`): the
recursion walks FOUR children, granting when all hold and denying the moment
one does not. -/
theorem eval_four_way_and {ε : Type} :
    let a := node "compare" "Gte" (.int 3) []
    let b := node "compare" "Lt" (.int 10) []
    let c := node "compare" "Neq" (.int 5) []
    let d := node "true" "" (.int 0) []
    (evalTree (node "and" "" (.int 0) [a, b, c, d]) (.int 7) : JsResult ε Bool) = pure true
      ∧ (evalTree (node "and" "" (.int 0) [a, b, c, d]) (.int 5) : JsResult ε Bool)
        = pure false := by
  intro a b c d
  have hb : ∀ f : JsNum, (evalTree b f : JsResult ε Bool) = JsNum.lt f (.int 10) := fun f =>
    evalTree_compare_other b f rfl (by simpa [b] using op_lt_ne_eq)
      (by simpa [b] using op_lt_ne_neq) (by simpa [b] using op_lt_ne_gte)
  have ha : ∀ f : JsNum, (evalTree a f : JsResult ε Bool) = JsNum.ge f (.int 3) := fun f =>
    evalTree_compare_gte a f rfl rfl
  have hc : ∀ f : JsNum, (evalTree c f : JsResult ε Bool)
      = (JsNum.strictEq (.int 5) f >>= fun b => pure (!b)) := fun f =>
    evalTree_compare_neq c f rfl rfl
  have hd : ∀ f : JsNum, (evalTree d f : JsResult ε Bool) = pure true := fun f =>
    evalTree_true d f rfl
  constructor
  · rw [evalTree_and _ _ rfl]
    simp only [TsLean.Array.mapM, ha, hb, hc, hd, pure_bind]
    rfl
  · rw [evalTree_and _ _ rfl]
    simp only [TsLean.Array.mapM, ha, hb, hc, hd, pure_bind]
    rfl

/-- A concrete TWO-LEVEL-DEEP witness for the direct form (legacy
`evalDirect_nested_witness`): `and(or(compare Eq 1, compare Gte 5), true)`. -/
theorem evalDirect_nested_witness {ε : Type} :
    let leaf1 := node "compare" "Eq" (.int 1) []
    let leaf2 := node "compare" "Gte" (.int 5) []
    let orNode := node "or" "" (.int 0) [leaf1, leaf2]
    let top := node "and" "" (.int 0) [orNode, node "true" "" (.int 0) []]
    (evalTreeDirect top (.int 5) : JsResult ε Bool) = pure true
      ∧ (evalTreeDirect top (.int 0) : JsResult ε Bool) = pure false := by
  intro leaf1 leaf2 orNode top
  have h1 : ∀ f : JsNum, (evalTreeDirect leaf1 f : JsResult ε Bool) = JsNum.strictEq (.int 1) f :=
    fun f => evalTreeDirect_compare_eq leaf1 f rfl rfl
  have h2 : ∀ f : JsNum, (evalTreeDirect leaf2 f : JsResult ε Bool) = JsNum.ge f (.int 5) :=
    fun f => evalTreeDirect_compare_gte leaf2 f rfl rfl
  have ho : ∀ f : JsNum, (evalTreeDirect orNode f : JsResult ε Bool)
      = TsLean.Array.someM (fun c => evalTreeDirect c f) [leaf1, leaf2] := fun f =>
    evalTreeDirect_or orNode f rfl
  have ht : ∀ f : JsNum, (evalTreeDirect (node "true" "" (.int 0) []) f : JsResult ε Bool)
      = pure true := fun f => evalTreeDirect_true _ f rfl
  constructor
  · rw [evalTreeDirect_and _ _ rfl]
    simp only [top, TsLean.Array.everyM, ho, TsLean.Array.someM, h1, h2, ht, pure_bind]
    rfl
  · rw [evalTreeDirect_and _ _ rfl]
    simp only [top, TsLean.Array.everyM, ho, TsLean.Array.someM, h1, h2, ht, pure_bind]
    rfl

/-! ## Faults, NaN and the eager/short-circuit split (what `Nat` could not say) -/

theorem failModel_ne_pure {ε α : Type} (e : ModelError) (b : α) :
    (failModel e : JsResult ε α) ≠ pure b := by
  intro h
  have := congrArg TsLean.run h
  simp [failModel, TsLean.run, pure, ExceptT.pure, ExceptT.mk, ExceptT.run] at this

/-- A leaf that fails the model: `compare Eq` of an erased `frac` bound against
an erased `frac` field (`frac === frac` cannot be decided). -/
abbrev faulty : Record_PNode := node "compare" "Eq" (.frac .oneHalf) []

theorem faulty_faults {ε : Type} :
    (evalTree faulty (.frac .oneHalf) : JsResult ε Bool) = failModel .nonIntegral :=
  evalTree_compare_eq faulty (.frac .oneHalf) rfl rfl

theorem faultyDirect_faults {ε : Type} :
    (evalTreeDirect faulty (.frac .oneHalf) : JsResult ε Bool) = failModel .nonIntegral :=
  evalTreeDirect_compare_eq faulty (.frac .oneHalf) rfl rfl

abbrev tt : Record_PNode := node "true" "" (.int 0) []

/-- P1: the eager `or` faults although its FIRST child grants: the later
faulty child is still mapped.  So the legacy `eval_or_general` is false without
the no-fault premise. -/
theorem eval_or_eager_fault_witness {ε : Type} :
    (evalTree (node "or" "" (.int 0) [tt, faulty]) (.frac .oneHalf) : JsResult ε Bool)
        = failModel .nonIntegral
      ∧ ¬ ((evalTree (node "or" "" (.int 0) [tt, faulty]) (.frac .oneHalf) : JsResult ε Bool) = pure true
        ↔ ∃ c ∈ [tt, faulty], (evalTree c (.frac .oneHalf) : JsResult ε Bool) = pure true) := by
  have h : (evalTree (node "or" "" (.int 0) [tt, faulty]) (.frac .oneHalf) : JsResult ε Bool)
      = failModel .nonIntegral := by
    rw [evalTree_or _ _ rfl]
    simp only [TsLean.Array.mapM, evalTree_true tt _ rfl, faulty_faults, pure_bind]
    rfl
  refine ⟨h, ?_⟩
  rw [h]
  intro hi
  have : ∃ c ∈ [tt, faulty], (evalTree c (.frac .oneHalf) : JsResult ε Bool) = pure true :=
    ⟨tt, by simp, evalTree_true tt _ rfl⟩
  exact failModel_ne_pure _ _ (hi.2 this)

/-- P2: the direct `or` SHORT-CIRCUITS: a granting first child hides a faulty
second one (`pure true`), where the eager `evalTree` faults. -/
theorem evalDirect_or_short_circuit_witness {ε : Type} :
    (evalTreeDirect (node "or" "" (.int 0) [tt, faulty]) (.frac .oneHalf) : JsResult ε Bool) = pure true := by
  rw [evalTreeDirect_or _ _ rfl]
  simp only [TsLean.Array.someM, evalTreeDirect_true tt _ rfl, pure_bind]
  rfl

/-- P2: a faulty child BEFORE the granting one faults the direct `or`, so its
legacy `∃ c ∈ children` form is false without the totality premise. -/
theorem evalDirect_or_fault_witness {ε : Type} :
    (evalTreeDirect (node "or" "" (.int 0) [faulty, tt]) (.frac .oneHalf) : JsResult ε Bool)
        = failModel .nonIntegral
      ∧ ¬ ((evalTreeDirect (node "or" "" (.int 0) [faulty, tt]) (.frac .oneHalf) : JsResult ε Bool) = pure true
        ↔ ∃ c ∈ [faulty, tt], (evalTreeDirect c (.frac .oneHalf) : JsResult ε Bool) = pure true) := by
  have h : (evalTreeDirect (node "or" "" (.int 0) [faulty, tt]) (.frac .oneHalf) : JsResult ε Bool)
      = failModel .nonIntegral := by
    rw [evalTreeDirect_or _ _ rfl]
    simp only [TsLean.Array.someM, faultyDirect_faults]
    rfl
  refine ⟨h, ?_⟩
  rw [h]
  intro hi
  have : ∃ c ∈ [faulty, tt], (evalTreeDirect c (.frac .oneHalf) : JsResult ε Bool) = pure true :=
    ⟨tt, by simp, evalTreeDirect_true tt _ rfl⟩
  exact failModel_ne_pure _ _ (hi.2 this)

/-- The premise of `eval_or_general`/`evalDirect_or_general` is satisfiable: an
`or` of leaves that never fault (`true`/`false` leaves), on any field. -/
theorem or_premise_witness {ε : Type} (field : JsNum) :
    (∀ c ∈ [tt, node "false" "" (.int 0) []],
        ∃ b, (evalTree c field : JsResult ε Bool) = pure b) ∧
      (evalTree (node "or" "" (.int 0) [tt, node "false" "" (.int 0) []]) field
        : JsResult ε Bool) = pure true := by
  have hf : (evalTree (node "false" "" (.int 0) []) field : JsResult ε Bool) = pure false :=
    evalTree_false _ _ rfl
  refine ⟨?_, ?_⟩
  · intro c hc
    simp only [List.mem_cons, List.not_mem_nil, or_false] at hc
    rcases hc with rfl | rfl
    · exact ⟨true, evalTree_true tt _ rfl⟩
    · exact ⟨false, hf⟩
  · rw [evalTree_or _ _ rfl]
    simp only [TsLean.Array.mapM, evalTree_true tt _ rfl, hf, pure_bind]
    rfl

/-- NaN: `compare Neq` GRANTS on a NaN field (`bound !== NaN` is `true`) while
`Eq` and `Gte` deny; the legacy `Nat` model had no NaN. -/
theorem compare_nan_field {ε : Type} (bound : JsNum) :
    (evalTree ({ tag := JsString.ofUtf16 "compare", op := JsString.ofUtf16 "Neq", bound := bound, children := [] } : Record_PNode) .nan
        : JsResult ε Bool) = pure true
    ∧ (evalTree ({ tag := JsString.ofUtf16 "compare", op := JsString.ofUtf16 "Eq", bound := bound, children := [] } : Record_PNode) .nan
        : JsResult ε Bool) = pure false
    ∧ (evalTree ({ tag := JsString.ofUtf16 "compare", op := JsString.ofUtf16 "Gte", bound := bound, children := [] } : Record_PNode) .nan
        : JsResult ε Bool) = pure false := by
  refine ⟨?_, ?_, ?_⟩
  · rw [evalTree_compare_neq _ _ rfl rfl]
    cases bound <;> rfl
  · rw [evalTree_compare_eq _ _ rfl rfl]
    cases bound <;> rfl
  · rw [evalTree_compare_gte _ _ rfl rfl]
    cases bound <;> rfl

/-! ## Outcome (termination and the only failure) -/

/-- Every JS comparison of the leaves fails only with the erased-`frac`
model fault. -/
theorem cmp_outcome {ε : Type} (r : JsResult ε Bool)
    (h : (∃ a b : JsNum, r = JsNum.strictEq a b) ∨ (∃ a b : JsNum, r = JsNum.lt a b)
      ∨ (∃ a b : JsNum, r = JsNum.ge a b)) :
    (∃ b, r = pure b) ∨ r = failModel .nonIntegral := by
  rcases h with ⟨a, b, rfl⟩ | ⟨a, b, rfl⟩ | ⟨a, b, rfl⟩ <;>
    cases a <;> cases b <;> first | (left; exact ⟨_, rfl⟩) | (right; rfl)

theorem evalTree_outcome {ε : Type} (f : JsNum) :
    ∀ n : Record_PNode,
      (∃ b, (evalTree n f : JsResult ε Bool) = pure b) ∨
        (evalTree n f : JsResult ε Bool) = failModel .nonIntegral := by
  apply pnode_ind
  intro n ih
  by_cases h1 : n.tag = JsString.ofUtf16 "true"
  · exact Or.inl ⟨_, evalTree_true n f h1⟩
  by_cases h2 : n.tag = JsString.ofUtf16 "false"
  · exact Or.inl ⟨_, evalTree_false n f h2⟩
  by_cases h3 : n.tag = JsString.ofUtf16 "compare"
  · by_cases o1 : n.op = JsString.ofUtf16 "Eq"
    · rw [evalTree_compare_eq n f h3 o1]
      exact cmp_outcome _ (Or.inl ⟨_, _, rfl⟩)
    by_cases o2 : n.op = JsString.ofUtf16 "Neq"
    · rw [evalTree_compare_neq n f h3 o2]
      rcases cmp_outcome (JsNum.strictEq n.bound f : JsResult ε Bool) (Or.inl ⟨_, _, rfl⟩)
        with ⟨b, hb⟩ | hb
      · left; exact ⟨!b, by rw [hb]; rfl⟩
      · right; rw [hb]; rfl
    by_cases o3 : n.op = JsString.ofUtf16 "Gte"
    · rw [evalTree_compare_gte n f h3 o3]
      exact cmp_outcome _ (Or.inr (Or.inr ⟨_, _, rfl⟩))
    · rw [evalTree_compare_other n f h3 o1 o2 o3]
      exact cmp_outcome _ (Or.inr (Or.inl ⟨_, _, rfl⟩))
  have hm : (∃ ys, TsLean.Array.mapM (fun c => (evalTree c f : JsResult ε Bool)) n.children = pure ys) ∨
      TsLean.Array.mapM (fun c => (evalTree c f : JsResult ε Bool)) n.children
        = failModel .nonIntegral := mapM_outcome _ _ _ ih
  by_cases h4 : n.tag = JsString.ofUtf16 "and"
  · rw [evalTree_and n f h4]
    rcases hm with ⟨ys, hys⟩ | hf
    · left; exact ⟨_, by rw [hys]; rfl⟩
    · right; rw [hf]; rfl
  by_cases h5 : n.tag = JsString.ofUtf16 "or"
  · rw [evalTree_or n f h5]
    rcases hm with ⟨ys, hys⟩ | hf
    · left; exact ⟨_, by rw [hys]; rfl⟩
    · right; rw [hf]; rfl
  by_cases h6 : n.tag = JsString.ofUtf16 "negate"
  · rw [evalTree_negate n f h6]
    rcases hm with ⟨ys, hys⟩ | hf
    · left; exact ⟨_, by rw [hys]; rfl⟩
    · right; rw [hf]; rfl
  · exact Or.inl ⟨_, evalTree_unknown n f h1 h2 h3 h4 h5 h6⟩

theorem evalTreeDirect_outcome {ε : Type} (f : JsNum) :
    ∀ n : Record_PNode,
      (∃ b, (evalTreeDirect n f : JsResult ε Bool) = pure b) ∨
        (evalTreeDirect n f : JsResult ε Bool) = failModel .nonIntegral := by
  apply pnode_ind
  intro n ih
  by_cases h1 : n.tag = JsString.ofUtf16 "true"
  · exact Or.inl ⟨_, evalTreeDirect_true n f h1⟩
  by_cases h2 : n.tag = JsString.ofUtf16 "false"
  · exact Or.inl ⟨_, evalTreeDirect_false n f h2⟩
  by_cases h3 : n.tag = JsString.ofUtf16 "compare"
  · by_cases o1 : n.op = JsString.ofUtf16 "Eq"
    · rw [evalTreeDirect_compare_eq n f h3 o1]
      exact cmp_outcome _ (Or.inl ⟨_, _, rfl⟩)
    by_cases o2 : n.op = JsString.ofUtf16 "Neq"
    · rw [evalTreeDirect_compare_neq n f h3 o2]
      rcases cmp_outcome (JsNum.strictEq n.bound f : JsResult ε Bool) (Or.inl ⟨_, _, rfl⟩)
        with ⟨b, hb⟩ | hb
      · left; exact ⟨!b, by rw [hb]; rfl⟩
      · right; rw [hb]; rfl
    by_cases o3 : n.op = JsString.ofUtf16 "Gte"
    · rw [evalTreeDirect_compare_gte n f h3 o3]
      exact cmp_outcome _ (Or.inr (Or.inr ⟨_, _, rfl⟩))
    · rw [evalTreeDirect_compare_other n f h3 o1 o2 o3]
      exact cmp_outcome _ (Or.inr (Or.inl ⟨_, _, rfl⟩))
  by_cases h4 : n.tag = JsString.ofUtf16 "and"
  · rw [evalTreeDirect_and n f h4]
    exact everyM_outcome _ _ _ ih
  by_cases h5 : n.tag = JsString.ofUtf16 "or"
  · rw [evalTreeDirect_or n f h5]
    exact someM_outcome _ _ _ ih
  by_cases h6 : n.tag = JsString.ofUtf16 "negate"
  · rw [evalTreeDirect_negate n f h6]
    rcases someM_outcome (fun c => (evalTreeDirect c f : JsResult ε Bool)) .nonIntegral _ ih
      with ⟨b, hb⟩ | hb
    · left; exact ⟨!b, by rw [hb]; rfl⟩
    · right; rw [hb]; rfl
  · exact Or.inl ⟨_, evalTreeDirect_unknown n f h1 h2 h3 h4 h5 h6⟩

/-! ## The two evaluation shapes agree wherever the eager one succeeds -/

theorem pw_mono {α β : Type} {R S : α → β → Prop} :
    ∀ {xs ys}, Pw R xs ys → (∀ x ∈ xs, ∀ y, R x y → S x y) → Pw S xs ys
  | _, _, .nil, _ => .nil
  | _, _, .cons hab t, h =>
    .cons (h _ (List.mem_cons_self ..) _ hab)
      (pw_mono t (fun x hx y hxy => h x (List.mem_cons_of_mem _ hx) y hxy))

/-- `everyM` over callbacks that each returned `pure r` returns `pure (all rs)`. -/
theorem everyM_of_pw {ε α : Type} (p : α → JsResult ε Bool) :
    ∀ {xs rs}, Pw (fun x r => p x = pure r) xs rs →
      TsLean.Array.everyM p xs = pure (rs.all fun r => r)
  | _, _, .nil => rfl
  | _, _, .cons hab t => by
    simp only [TsLean.Array.everyM, hab, pure_bind, List.all_cons]
    cases ‹Bool› <;> simp [everyM_of_pw p t]

/-- `someM` over callbacks that each returned `pure r` returns `pure (any rs)`. -/
theorem someM_of_pw {ε α : Type} (p : α → JsResult ε Bool) :
    ∀ {xs rs}, Pw (fun x r => p x = pure r) xs rs →
      TsLean.Array.someM p xs = pure (rs.any fun r => r)
  | _, _, .nil => rfl
  | _, _, .cons hab t => by
    simp only [TsLean.Array.someM, hab, pure_bind, List.any_cons]
    cases ‹Bool› <;> simp [someM_of_pw p t]

/-- INV-QD-018: wherever the eager `evalTree` succeeds the short-circuit
`evalTreeDirect` (qadi's `dispatchPredicate` shape) returns the SAME boolean.
The converse is false (`evalDirect_or_short_circuit_witness`: the direct form
succeeds where the eager one faults). -/
theorem evalTree_imp_direct {ε : Type} (f : JsNum) :
    ∀ n : Record_PNode, ∀ b : Bool,
      (evalTree n f : JsResult ε Bool) = pure b → (evalTreeDirect n f : JsResult ε Bool) = pure b := by
  apply pnode_ind
  intro n ih b h
  by_cases h1 : n.tag = JsString.ofUtf16 "true"
  · rw [evalTree_true n f h1] at h; rw [evalTreeDirect_true n f h1]; exact h
  by_cases h2 : n.tag = JsString.ofUtf16 "false"
  · rw [evalTree_false n f h2] at h; rw [evalTreeDirect_false n f h2]; exact h
  by_cases h3 : n.tag = JsString.ofUtf16 "compare"
  · by_cases o1 : n.op = JsString.ofUtf16 "Eq"
    · rw [evalTree_compare_eq n f h3 o1] at h; rw [evalTreeDirect_compare_eq n f h3 o1]; exact h
    by_cases o2 : n.op = JsString.ofUtf16 "Neq"
    · rw [evalTree_compare_neq n f h3 o2] at h; rw [evalTreeDirect_compare_neq n f h3 o2]; exact h
    by_cases o3 : n.op = JsString.ofUtf16 "Gte"
    · rw [evalTree_compare_gte n f h3 o3] at h; rw [evalTreeDirect_compare_gte n f h3 o3]; exact h
    · rw [evalTree_compare_other n f h3 o1 o2 o3] at h
      rw [evalTreeDirect_compare_other n f h3 o1 o2 o3]; exact h
  by_cases h4 : n.tag = JsString.ofUtf16 "and"
  · rw [evalTree_and n f h4] at h
    rw [evalTreeDirect_and n f h4]
    obtain ⟨rs, hrs, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
    have hpw := TsLean.Spec.mapM_eq_pure (fun c => (evalTree c f : JsResult ε Bool)) n.children rs hrs
    have hpw' := pw_mono hpw (fun c hc r hr => ih c hc r hr)
    rw [everyM_of_pw _ hpw']
    exact h2
  by_cases h5 : n.tag = JsString.ofUtf16 "or"
  · rw [evalTree_or n f h5] at h
    rw [evalTreeDirect_or n f h5]
    obtain ⟨rs, hrs, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
    have hpw := TsLean.Spec.mapM_eq_pure (fun c => (evalTree c f : JsResult ε Bool)) n.children rs hrs
    have hpw' := pw_mono hpw (fun c hc r hr => ih c hc r hr)
    rw [someM_of_pw _ hpw']
    exact h2
  by_cases h6 : n.tag = JsString.ofUtf16 "negate"
  · rw [evalTree_negate n f h6] at h
    rw [evalTreeDirect_negate n f h6]
    obtain ⟨rs, hrs, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
    have hpw := TsLean.Spec.mapM_eq_pure (fun c => (evalTree c f : JsResult ε Bool)) n.children rs hrs
    have hpw' := pw_mono hpw (fun c hc r hr => ih c hc r hr)
    rw [someM_of_pw _ hpw', pure_bind]
    exact h2
  · rw [evalTree_unknown n f h1 h2 h3 h4 h5 h6] at h
    rw [evalTreeDirect_unknown n f h1 h2 h3 h4 h5 h6]; exact h

end TsLeanProofs.PredicateTree
