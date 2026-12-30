import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.MatcherEval

/-!
# MatcherEval — proofs over the GENERATED corpus (T-P2-11i)

Theorems about the emitted `TsLeanCorpus.Apps.MatcherEval.evaluateMExpr`
(INV-QD-011/018; fixtures/apps/matcher-eval.ts): qadi's `Matcher.ts`
`evaluateMatcher` SomeMatch/EveryMatch idiom, flattened to one recursive
`Record_MExpr` whose own recursive call sits *inside* a `.some()`/`.every()`
array callback, not in tail position.

## What is emitted (read first)

* `Record_MExpr` is a nominal self-recursive `structure`
  `{ tag : JsString, bound : JsNum, inner : Option Record_MExpr }`.  The node
  kind is an ordinary string FIELD; every statement reads it from the field
  value (`n.tag = JsString.ofUtf16 "gte"`), never from a Lean type.
* `evaluateMExpr` is a `partial_fixpoint` over `JsResult ε Bool`, generic in the
  fault type `ε`.  Lean exposes only the unfolding equation; everything below is
  derived from it and from structural induction over the tree (`mexpr_ind`).
  A Lean `Record_MExpr` is a finite tree, so evaluation terminates on it
  (`evaluateMExpr_outcome`); a cyclic JS object graph is not a Lean value.
* The three array callbacks are the monadic Array facade
  (`TsLean.Array.everyM` / `someM`, interpreted: ADR-EL-010), so the recursive
  call inside the callback is fully provable with NO hypothesis about an
  external.  No `ext_*` is used by this module.
* `v >= bound` is `TsLean.JsNum.ge`, a JS comparison that models NaN (`false`)
  and the erased `frac` (`failModel .nonIntegral`).  No trichotomy/`omega` on
  `JsNum`; integer statements carry the explicit `.int` shape.

## Divergences from the legacy theorems (details in the T-P2-11i report)

* M1: the scalar comparison is `JsNum.ge`, not `decide (v ≥ bound)`: the legacy
  `Nat` statement holds only for `.int` operands
  (`eval_gte_singleton_int`); in general it is `JsNum.ge v bound`
  (`eval_gte_singleton`), which is `false` for NaN and a model fault for `frac`
  (`eval_gte_nan_denies`, `eval_gte_frac_faults`).
* M2: the legacy docstring says `every`/`gte` "deny on the empty list"; the
  program GRANTS: JS `[].every(..)` is `true` (`eval_gte_nil_grants`) while
  `[].some(..)` is `false` (`eval_some_nil_denies`).  The legacy theorem
  `every_gte_same_as_gte` (both sides equal) is true, the prose was wrong.
* M3: `some_gte_flattens` / `every_gte_same_as_gte` are stated with independent
  outer and inner bounds (the emitted `some`/`every` rows ignore the outer
  node's `bound`); the legacy statements fixed both to one `b`.
-/

namespace TsLeanProofs.MatcherEval

open TsLean TsLean.Spec TsLeanCorpus.Apps.MatcherEval

attribute [local simp] TsLean.Spec.pure_inj

/-! ## Structural induction over the tree -/

/-- Structural induction over `Option Record_MExpr` (the nested inductive has
no usable `induction` motive for the `Option` position, so induct on `sizeOf`). -/
theorem mexpr_ind (P : Option Record_MExpr → Prop) (hnone : P none)
    (hsome : ∀ n : Record_MExpr, P n.inner → P (some n)) : ∀ t, P t := by
  suffices h : ∀ k t, sizeOf t < k → P t from fun t => h _ t (Nat.lt_succ_self _)
  intro k
  induction k with
  | zero => intro t h; omega
  | succ k ih =>
    intro t h
    cases t with
    | none => exact hnone
    | some n =>
      cases n with
      | mk tag bound inner =>
        apply hsome
        apply ih; simp at h ⊢; omega

/-! ## Array-facade helpers -/

/-- `everyM` of a singleton is the predicate itself (as a boolean result). -/
theorem everyM_singleton {ε α : Type} (p : α → JsResult ε Bool) (x : α) :
    TsLean.Array.everyM p [x] = p x := by
  have h : (fun ok : Bool => if ok then (pure true : JsResult ε Bool) else pure false) = pure := by
    funext ok; cases ok <;> rfl
  simp only [TsLean.Array.everyM, h, bind_pure]

/-- `someM` of a singleton is the predicate itself. -/
theorem someM_singleton {ε α : Type} (p : α → JsResult ε Bool) (x : α) :
    TsLean.Array.someM p [x] = p x := by
  have h : (fun ok : Bool => if ok then (pure true : JsResult ε Bool) else pure false) = pure := by
    funext ok; cases ok <;> rfl
  simp only [TsLean.Array.someM, h, bind_pure]

/-- `everyM` of an ok-pure callback is `List.all`. -/
theorem everyM_pure {ε α : Type} (q : α → Bool) (xs : List α) :
    TsLean.Array.everyM (fun x => (pure (q x) : JsResult ε Bool)) xs = pure (xs.all q) := by
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    simp only [TsLean.Array.everyM, pure_bind, List.all_cons]
    cases q x <;> simp [ih]

/-- `someM` of an ok-pure callback is `List.any`. -/
theorem someM_pure {ε α : Type} (q : α → Bool) (xs : List α) :
    TsLean.Array.someM (fun x => (pure (q x) : JsResult ε Bool)) xs = pure (xs.any q) := by
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    simp only [TsLean.Array.someM, pure_bind, List.any_cons]
    cases q x <;> simp [ih]

/-- If every callback outcome is `pure b` or the fault `e`, so is `everyM`. -/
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

/-- If every callback outcome is `pure b` or the fault `e`, so is `someM`. -/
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

/-- The only failure of a JS `>=` on `JsNum` is the erased-`frac` model fault. -/
theorem ge_outcome {ε : Type} (a b : JsNum) :
    (∃ x, (JsNum.ge a b : JsResult ε Bool) = pure x) ∨
      (JsNum.ge a b : JsResult ε Bool) = failModel .nonIntegral := by
  cases a <;> cases b <;>
    first | (left; exact ⟨_, rfl⟩) | (right; rfl)

/-! ## Unfolding equations, one per tag (tag read from the field value) -/

private theorem ne_some_gte : JsString.ofUtf16 "some" ≠ JsString.ofUtf16 "gte" := by decide
private theorem ne_every_gte : JsString.ofUtf16 "every" ≠ JsString.ofUtf16 "gte" := by decide
private theorem ne_every_some : JsString.ofUtf16 "every" ≠ JsString.ofUtf16 "some" := by decide

/-- An absent node never grants (legacy `eval_none`), for every value list. -/
theorem eval_none {ε : Type} (values : List JsNum) :
    (evaluateMExpr none values : JsResult ε Bool) = pure false := by
  rw [evaluateMExpr]; simp

/-- A `"gte"` node is `values.every(v => v >= bound)` (interpreted `everyM`). -/
theorem eval_gte {ε : Type} (n : Record_MExpr) (values : List JsNum)
    (h : n.tag = JsString.ofUtf16 "gte") :
    (evaluateMExpr (some n) values : JsResult ε Bool)
      = TsLean.Array.everyM (fun v => JsNum.ge v n.bound) values := by
  rw [evaluateMExpr]; simp [h]

/-- A `"some"` node asks its child about each element rewrapped as a singleton
(legacy `eval_some_unfolds`): the recursive call really sits inside the callback. -/
theorem eval_some {ε : Type} (n : Record_MExpr) (values : List JsNum)
    (h : n.tag = JsString.ofUtf16 "some") :
    (evaluateMExpr (some n) values : JsResult ε Bool)
      = TsLean.Array.someM (fun v => evaluateMExpr n.inner [v]) values := by
  rw [evaluateMExpr]; simp [h, ne_some_gte]

/-- An `"every"` node is the same pass-through into `everyM` (legacy
`eval_every_unfolds`). -/
theorem eval_every {ε : Type} (n : Record_MExpr) (values : List JsNum)
    (h : n.tag = JsString.ofUtf16 "every") :
    (evaluateMExpr (some n) values : JsResult ε Bool)
      = TsLean.Array.everyM (fun v => evaluateMExpr n.inner [v]) values := by
  rw [evaluateMExpr]; simp [h, ne_every_gte, ne_every_some]

/-- Any other tag denies. -/
theorem eval_unknown {ε : Type} (n : Record_MExpr) (values : List JsNum)
    (h1 : n.tag ≠ JsString.ofUtf16 "gte") (h2 : n.tag ≠ JsString.ofUtf16 "some")
    (h3 : n.tag ≠ JsString.ofUtf16 "every") :
    (evaluateMExpr (some n) values : JsResult ε Bool) = pure false := by
  rw [evaluateMExpr]; simp [h1, h2, h3]

/-! ## Legacy statements -/

/-- A `"gte"` leaf applied to a singleton is exactly the JS comparison
`v >= bound` (legacy `eval_gte_singleton`, without the `Nat` assumption). -/
theorem eval_gte_singleton {ε : Type} (bound v : JsNum) :
    (evaluateMExpr (some ({ tag := JsString.ofUtf16 "gte", bound := bound, inner := none } : Record_MExpr)) [v] : JsResult ε Bool)
      = JsNum.ge v bound := by
  rw [eval_gte _ _ rfl, everyM_singleton]

/-- The legacy `decide (v ≥ bound)` form, for integer operands (`JsNum.int`). -/
theorem eval_gte_singleton_int {ε : Type} (bound v : Int) :
    (evaluateMExpr (some ({ tag := JsString.ofUtf16 "gte", bound := .int bound, inner := none } : Record_MExpr)) [.int v]
      : JsResult ε Bool) = pure (decide (v ≥ bound)) := by
  rw [eval_gte_singleton]; rfl

/-- The `"some"` composite over its child, legacy shape. -/
theorem eval_some_unfolds {ε : Type} (inner : Option Record_MExpr) (bound : JsNum)
    (values : List JsNum) :
    (evaluateMExpr (some ({ tag := JsString.ofUtf16 "some", bound := bound, inner := inner } : Record_MExpr)) values
      : JsResult ε Bool)
      = TsLean.Array.someM (fun v => evaluateMExpr inner [v]) values :=
  eval_some _ _ rfl

/-- The `"every"` composite over its child, legacy shape. -/
theorem eval_every_unfolds {ε : Type} (inner : Option Record_MExpr) (bound : JsNum)
    (values : List JsNum) :
    (evaluateMExpr (some ({ tag := JsString.ofUtf16 "every", bound := bound, inner := inner } : Record_MExpr)) values
      : JsResult ε Bool)
      = TsLean.Array.everyM (fun v => evaluateMExpr inner [v]) values :=
  eval_every _ _ rfl

/-- `some(gte(b))` flattens through both recursion levels to exactly
`values.some(v => v >= b)` (legacy `some_gte_flattens`; outer bound arbitrary). -/
theorem some_gte_flattens {ε : Type} (outer bound : JsNum) (values : List JsNum) :
    (evaluateMExpr (some ({ tag := JsString.ofUtf16 "some", bound := outer, inner := (some ({ tag := JsString.ofUtf16 "gte", bound := bound, inner := none } : Record_MExpr)) } : Record_MExpr)) values : JsResult ε Bool)
      = TsLean.Array.someM (fun v => JsNum.ge v bound) values := by
  rw [eval_some_unfolds]
  congr 1
  funext v
  exact eval_gte_singleton bound v

/-- `every(gte(b))` is exactly `gte(b)` applied directly to the same values
(legacy `every_gte_same_as_gte`; outer bound arbitrary). -/
theorem every_gte_same_as_gte {ε : Type} (outer bound : JsNum) (values : List JsNum) :
    (evaluateMExpr (some ({ tag := JsString.ofUtf16 "every", bound := outer, inner := (some ({ tag := JsString.ofUtf16 "gte", bound := bound, inner := none } : Record_MExpr)) } : Record_MExpr)) values : JsResult ε Bool)
      = evaluateMExpr (some ({ tag := JsString.ofUtf16 "gte", bound := bound, inner := none } : Record_MExpr)) values := by
  rw [eval_every_unfolds, eval_gte _ _ rfl]
  congr 1
  funext v
  exact eval_gte_singleton bound v

/-- Concrete witness (legacy `some_gte_three_witness`): `some(gte(3))` grants on
`[1, 2, 5]` and denies on `[1, 2]`. -/
theorem some_gte_three_witness {ε : Type} :
    (evaluateMExpr (some ({ tag := JsString.ofUtf16 "some", bound := .int 3, inner := (some ({ tag := JsString.ofUtf16 "gte", bound := .int 3, inner := none } : Record_MExpr)) } : Record_MExpr))
        [.int 1, .int 2, .int 5] : JsResult ε Bool) = pure true
    ∧ (evaluateMExpr (some ({ tag := JsString.ofUtf16 "some", bound := .int 3, inner := (some ({ tag := JsString.ofUtf16 "gte", bound := .int 3, inner := none } : Record_MExpr)) } : Record_MExpr))
        [.int 1, .int 2] : JsResult ε Bool) = pure false := by
  constructor <;>
  · rw [some_gte_flattens]
    simp [TsLean.Array.someM, JsNum.ge, JsNum.le]

/-! ## Empty list, NaN, frac (what the legacy `Nat` model could not say) -/

/-- `[].every(..)` is `true`: a `"gte"` node GRANTS on the empty list (the
legacy docstring said "deny"; see M2). -/
theorem eval_gte_nil_grants {ε : Type} (n : Record_MExpr)
    (h : n.tag = JsString.ofUtf16 "gte") :
    (evaluateMExpr (some n) [] : JsResult ε Bool) = pure true := by
  rw [eval_gte n _ h]; rfl

/-- `"every"` grants on the empty list. -/
theorem eval_every_nil_grants {ε : Type} (n : Record_MExpr)
    (h : n.tag = JsString.ofUtf16 "every") :
    (evaluateMExpr (some n) [] : JsResult ε Bool) = pure true := by
  rw [eval_every n _ h]; rfl

/-- `[].some(..)` is `false`: `"some"` denies on the empty list. -/
theorem eval_some_nil_denies {ε : Type} (n : Record_MExpr)
    (h : n.tag = JsString.ofUtf16 "some") :
    (evaluateMExpr (some n) [] : JsResult ε Bool) = pure false := by
  rw [eval_some n _ h]; rfl

/-- A NaN bound denies every singleton (`v >= NaN` is `false`). -/
theorem eval_gte_nan_denies {ε : Type} (v : JsNum) :
    (evaluateMExpr (some ({ tag := JsString.ofUtf16 "gte", bound := .nan, inner := none } : Record_MExpr)) [v]
      : JsResult ε Bool) = pure false := by
  rw [eval_gte_singleton]; cases v <;> rfl

/-- A NaN value never satisfies `gte`. -/
theorem eval_gte_nan_value_denies {ε : Type} (bound : JsNum) :
    (evaluateMExpr (some ({ tag := JsString.ofUtf16 "gte", bound := bound, inner := none } : Record_MExpr)) [.nan]
      : JsResult ε Bool) = pure false := by
  rw [eval_gte_singleton]; cases bound <;> rfl

/-- An integer value against an erased-`frac` bound fails the model
(`nonIntegral`), where JavaScript would compare the real fraction. -/
theorem eval_gte_frac_faults {ε : Type} (v : Int) (f : Fraction) :
    (evaluateMExpr (some ({ tag := JsString.ofUtf16 "gte", bound := .frac f, inner := none } : Record_MExpr)) [.int v]
      : JsResult ε Bool) = failModel .nonIntegral := by
  rw [eval_gte_singleton]; rfl

/-! ## Outcome: termination and the only failure -/

/-- On every Lean tree and value list, evaluation never diverges and never
throws: the result is `pure b`, or the model fault `nonIntegral` raised by `>=`
on an erased `frac`. -/
theorem evaluateMExpr_outcome {ε : Type} :
    ∀ (m : Option Record_MExpr) (values : List JsNum),
      (∃ b, (evaluateMExpr m values : JsResult ε Bool) = pure b) ∨
        (evaluateMExpr m values : JsResult ε Bool) = failModel .nonIntegral := by
  apply mexpr_ind
  · intro values; exact Or.inl ⟨false, eval_none values⟩
  · intro n ih values
    by_cases h1 : n.tag = JsString.ofUtf16 "gte"
    · rw [eval_gte n values h1]
      exact everyM_outcome _ _ _ (fun v _ => ge_outcome v n.bound)
    by_cases h2 : n.tag = JsString.ofUtf16 "some"
    · rw [eval_some n values h2]
      exact someM_outcome _ _ _ (fun v _ => ih [v])
    by_cases h3 : n.tag = JsString.ofUtf16 "every"
    · rw [eval_every n values h3]
      exact everyM_outcome _ _ _ (fun v _ => ih [v])
    · exact Or.inl ⟨false, eval_unknown n values h1 h2 h3⟩

/-- With every value and the `gte` bound an integer the result is the plain
boolean of the legacy `Nat` model (the satisfiable core of "fault-free"). -/
theorem eval_gte_int_total {ε : Type} (bound : Int) (values : List Int) :
    (evaluateMExpr (some ({ tag := JsString.ofUtf16 "gte", bound := .int bound, inner := none } : Record_MExpr))
        (values.map JsNum.int) : JsResult ε Bool)
      = pure (values.all fun v => decide (v ≥ bound)) := by
  rw [eval_gte _ _ rfl]
  induction values with
  | nil => rfl
  | cons x xs ih =>
    simp only [List.map_cons, TsLean.Array.everyM, List.all_cons]
    have hx : (JsNum.ge (.int x) (.int bound) : JsResult ε Bool) = pure (decide (bound ≤ x)) := rfl
    rw [hx, pure_bind]
    by_cases hb : bound ≤ x
    · simpa [hb, ge_iff_le] using ih
    · simp [hb, ge_iff_le]

end TsLeanProofs.MatcherEval
