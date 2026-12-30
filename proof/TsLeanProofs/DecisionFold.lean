import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.DecisionFold

/-!
# DecisionFold — proofs over the GENERATED corpus (T-P2-11c)

Theorems about the emitted `TsLeanCorpus.Apps.DecisionFold.evalNode` (INV-QD-005,
INV-QD-018; fixtures/apps/decision-fold.ts): the binary AllOf/AnyOf policy tree
over resolved leaves, deny by default.

## What is emitted (read first)

* `Record_PNode` is a nominal, self-recursive `structure`
  `{ tag key : JsString, bound : JsNum, left right : Option Record_PNode }`
  (T-P0-29).  The `tag` is an ordinary string FIELD: every statement below
  reads the node kind from the field value (`n.tag = JsString.ofUtf16 "allOf"`),
  never from a Lean type.
* `evalNode` is a `partial_fixpoint` over `JsResult ε Bool`.  Lean exposes only
  its unfolding equation (`evalNode.eq_1`) and fixpoint induction, no
  computation rule and no termination proof.  Everything here is derived from
  the unfolding equation and from structural induction over the tree (`pnode_ind`).
  A Lean `Record_PNode` value is a finite tree, so `evalNode` does terminate on
  it (`evalNode_outcome`); a cyclic JS object graph is not a Lean value and is
  out of the model.
* Array callbacks: `permissions.find(p => p === t.key)` sits inside a directly
  recursive function, so the translator interprets it through
  `TsLean.Array.findM` (T-P0-29 rule); no opaque external is involved and NO
  hypothesis about externals is needed anywhere in this file.
* `level >= t.bound` is `TsLean.JsNum.ge`, a JS comparison that models NaN
  (`false`) and the erased `frac` (`failModel .nonIntegral`).  No trichotomy is
  used on `JsNum`.

## Divergences from the legacy theorems (details in the T-P2-11c report)

* D1: the legacy function was a total Lean function over `Nat`; the emitted
  one returns `JsResult`, and its ONLY failure is `failModel .nonIntegral` from
  `>=` on an erased `frac` (`evalNode_outcome`).  Theorems that composed
  decisions therefore carry a premise that the children evaluate ok, or the
  explicit `FaultFree` invariant.
* D2: permission / role / level MONOTONICITY is FALSE for the emitted function
  without such a premise: a grant under fewer permissions can become a model
  fault under more permissions, because the extra permission lets an AllOf
  reach a fault-raising level leaf that the short-circuit skipped
  (`permission_monotone_fails_without_fault_freedom`).
* D3: the level bound is a `JsNum`.  The boundary theorem needs the bound to be
  neither NaN nor `frac` (`level_leaf_boundary_grants`); with a NaN bound the
  leaf DENIES for every level (`level_leaf_nan_bound_denies`), with a `frac`
  bound and an integral level it fails the model
  (`level_leaf_frac_bound_faults`).  The legacy `Nat` bound had neither case.
* D4: an unrecognised `tag` denies (`evalNode_unknown_tag_denies`); the legacy
  `String` tag had the same fall-through but no theorem.
-/

namespace TsLeanProofs.DecisionFold

open TsLean TsLean.Spec TsLeanCorpus.Apps.DecisionFold

attribute [local simp] TsLean.Spec.pure_inj

/-! ## Structural induction over the tree -/

/-- Structural induction over `Option Record_PNode` (the nested inductive has no
usable `induction` motive for the `Option` position, so induct on `sizeOf`). -/
theorem pnode_ind (P : Option Record_PNode → Prop) (hnone : P none)
    (hsome : ∀ n : Record_PNode, P n.left → P n.right → P (some n)) : ∀ t, P t := by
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
      | mk tag key bound l r =>
        apply hsome
        · apply ih; simp at h ⊢; omega
        · apply ih; simp at h ⊢; omega

/-! ## JsResult and JsNum helpers -/

/-- A bind whose head fails with a model fault fails with it. -/
theorem failModel_bind {ε α β : Type} (e : ModelError) (f : α → JsResult ε β) :
    ((failModel e : JsResult ε α) >>= f) = failModel e := rfl

/-- JS `<=` on `JsNum` is transitive whenever both premises are the ok-`true`
outcome.  Proved by cases on the five `JsNum` constructors (NaN and `frac`
premises are contradictory, not assumed away). -/
theorem le_trans_true {ε : Type} (a b c : JsNum)
    (h1 : (JsNum.le a b : JsResult ε Bool) = pure true)
    (h2 : (JsNum.le b c : JsResult ε Bool) = pure true) :
    (JsNum.le a c : JsResult ε Bool) = pure true := by
  replace h1 := congrArg TsLean.run h1
  replace h2 := congrArg TsLean.run h2
  suffices h : TsLean.run (JsNum.le a c : JsResult ε Bool) = TsLean.run (pure true : JsResult ε Bool) from
    congrArg ExceptT.mk h
  cases a <;> cases b <;> cases c <;>
    simp_all [TsLean.run, JsNum.le, failModel, pure, ExceptT.pure, ExceptT.mk, ExceptT.run] <;> try omega

/-- JS `>=` is reflexive exactly off NaN and `frac`. -/
theorem ge_refl_true {ε : Type} (a : JsNum) (h1 : a ≠ .nan) (h2 : ∀ v, a ≠ .frac v) :
    (JsNum.ge a a : JsResult ε Bool) = pure true := by
  cases a <;> simp_all [JsNum.ge, JsNum.le]

/-- The only failure of a JS `>=` on `JsNum` is the erased-`frac` model fault. -/
theorem ge_outcome {ε : Type} (a b : JsNum) :
    (∃ x, (JsNum.ge a b : JsResult ε Bool) = pure x) ∨
      (JsNum.ge a b : JsResult ε Bool) = failModel .nonIntegral := by
  cases a <;> cases b <;>
    first | (left; exact ⟨_, rfl⟩) | (right; rfl)

/-! ## Unfolding equations, one per tag (tag read from the field value) -/

theorem findM_pure_eq {ε α : Type} (q : α → Bool) (xs : List α) :
    TsLean.Array.findM (fun x => (pure (q x) : JsResult ε Bool)) xs = pure (xs.find? q) := by
  induction xs with
  | nil => simp [TsLean.Array.findM]
  | cons x xs ih =>
    simp only [TsLean.Array.findM, pure_bind, List.find?_cons]
    cases q x <;> simp [ih]

private theorem tag_ne_pr : JsString.ofUtf16 "role" ≠ JsString.ofUtf16 "permission" := by decide
private theorem tag_ne_lp : JsString.ofUtf16 "levelGte" ≠ JsString.ofUtf16 "permission" := by decide
private theorem tag_ne_lr : JsString.ofUtf16 "levelGte" ≠ JsString.ofUtf16 "role" := by decide
private theorem tag_ne_ap : JsString.ofUtf16 "allOf" ≠ JsString.ofUtf16 "permission" := by decide
private theorem tag_ne_ar : JsString.ofUtf16 "allOf" ≠ JsString.ofUtf16 "role" := by decide
private theorem tag_ne_al : JsString.ofUtf16 "allOf" ≠ JsString.ofUtf16 "levelGte" := by decide
private theorem tag_ne_np : JsString.ofUtf16 "anyOf" ≠ JsString.ofUtf16 "permission" := by decide
private theorem tag_ne_nr : JsString.ofUtf16 "anyOf" ≠ JsString.ofUtf16 "role" := by decide
private theorem tag_ne_nl : JsString.ofUtf16 "anyOf" ≠ JsString.ofUtf16 "levelGte" := by decide
private theorem tag_ne_na : JsString.ofUtf16 "anyOf" ≠ JsString.ofUtf16 "allOf" := by decide

/-- Absent tree: deny (fail-closed root). -/
theorem evalNode_none {ε : Type} (p r : List JsString) (lv : Option JsNum) :
    (evalNode none p r lv : JsResult ε Bool) = pure false := by
  rw [evalNode]; simp

/-- A `permission` leaf grants iff the asked key is held: `permissions.find(p => p === t.key)`
is `some` iff the key is a member (string `===` is `JsString` equality). -/
theorem evalNode_permission {ε : Type} (n : Record_PNode) (p r : List JsString) (lv : Option JsNum)
    (h : n.tag = JsString.ofUtf16 "permission") :
    (evalNode (some n) p r lv : JsResult ε Bool) = pure (decide (n.key ∈ p)) := by
  rw [evalNode]
  simp [Option.getDM, h, findM_pure_eq]
  by_cases hk : n.key ∈ p <;> simp [hk]

/-- A `role` leaf grants iff the asked key is a held role. -/
theorem evalNode_role {ε : Type} (n : Record_PNode) (p r : List JsString) (lv : Option JsNum)
    (h : n.tag = JsString.ofUtf16 "role") :
    (evalNode (some n) p r lv : JsResult ε Bool) = pure (decide (n.key ∈ r)) := by
  rw [evalNode]
  simp [Option.getDM, h, findM_pure_eq, tag_ne_pr]
  by_cases hk : n.key ∈ r <;> simp [hk]

/-- A `levelGte` leaf with no resolved level denies. -/
theorem evalNode_levelGte_none {ε : Type} (n : Record_PNode) (p r : List JsString)
    (h : n.tag = JsString.ofUtf16 "levelGte") :
    (evalNode (some n) p r none : JsResult ε Bool) = pure false := by
  rw [evalNode]
  simp [Option.getDM, h, tag_ne_lp, tag_ne_lr]

/-- A `levelGte` leaf with a resolved level is exactly the JS comparison
`level >= t.bound` (which may fail the model on an erased `frac`). -/
theorem evalNode_levelGte_some {ε : Type} (n : Record_PNode) (p r : List JsString) (v : JsNum)
    (h : n.tag = JsString.ofUtf16 "levelGte") :
    (evalNode (some n) p r (some v) : JsResult ε Bool) = JsNum.ge v n.bound := by
  rw [evalNode]
  simp [Option.getDM, h, tag_ne_lp, tag_ne_lr]

/-- `allOf`: JS `&&` — the right child is evaluated only when the left is `true`. -/
theorem evalNode_allOf {ε : Type} (n : Record_PNode) (p r : List JsString) (lv : Option JsNum)
    (h : n.tag = JsString.ofUtf16 "allOf") :
    (evalNode (some n) p r lv : JsResult ε Bool) =
      (evalNode n.left p r lv >>= fun a => if a then evalNode n.right p r lv else pure false) := by
  rw [evalNode]
  simp [Option.getDM, h, tag_ne_ap, tag_ne_ar, tag_ne_al]

/-- `anyOf`: JS `||` — the right child is evaluated only when the left is `false`. -/
theorem evalNode_anyOf {ε : Type} (n : Record_PNode) (p r : List JsString) (lv : Option JsNum)
    (h : n.tag = JsString.ofUtf16 "anyOf") :
    (evalNode (some n) p r lv : JsResult ε Bool) =
      (evalNode n.left p r lv >>= fun a => if a then pure true else evalNode n.right p r lv) := by
  rw [evalNode]
  simp [Option.getDM, h, tag_ne_np, tag_ne_nr, tag_ne_nl, tag_ne_na]

/-- Any tag outside the five known ones denies (the final `return false`). -/
theorem evalNode_unknown {ε : Type} (n : Record_PNode) (p r : List JsString) (lv : Option JsNum)
    (h1 : n.tag ≠ JsString.ofUtf16 "permission")
    (h2 : n.tag ≠ JsString.ofUtf16 "role")
    (h3 : n.tag ≠ JsString.ofUtf16 "levelGte")
    (h4 : n.tag ≠ JsString.ofUtf16 "allOf")
    (h5 : n.tag ≠ JsString.ofUtf16 "anyOf") :
    (evalNode (some n) p r lv : JsResult ε Bool) = pure false := by
  rw [evalNode]
  simp [Option.getDM, h1, h2, h3, h4, h5]

/-- Every node has one of the five tags or none of them (decidable string equality). -/
theorem tag_cases (n : Record_PNode) :
    n.tag = JsString.ofUtf16 "permission" ∨ n.tag = JsString.ofUtf16 "role" ∨
    n.tag = JsString.ofUtf16 "levelGte" ∨ n.tag = JsString.ofUtf16 "allOf" ∨
    n.tag = JsString.ofUtf16 "anyOf" ∨
    (n.tag ≠ JsString.ofUtf16 "permission" ∧ n.tag ≠ JsString.ofUtf16 "role" ∧
     n.tag ≠ JsString.ofUtf16 "levelGte" ∧ n.tag ≠ JsString.ofUtf16 "allOf" ∧
     n.tag ≠ JsString.ofUtf16 "anyOf") := by
  by_cases h1 : n.tag = JsString.ofUtf16 "permission"; · exact Or.inl h1
  by_cases h2 : n.tag = JsString.ofUtf16 "role"; · exact Or.inr (Or.inl h2)
  by_cases h3 : n.tag = JsString.ofUtf16 "levelGte"; · exact Or.inr (Or.inr (Or.inl h3))
  by_cases h4 : n.tag = JsString.ofUtf16 "allOf"; · exact Or.inr (Or.inr (Or.inr (Or.inl h4)))
  by_cases h5 : n.tag = JsString.ofUtf16 "anyOf"
  · exact Or.inr (Or.inr (Or.inr (Or.inr (Or.inl h5))))
  exact Or.inr (Or.inr (Or.inr (Or.inr (Or.inr ⟨h1, h2, h3, h4, h5⟩))))

/-! ## Outcome of the walk: terminates, and can only fail with `nonIntegral` -/

/-- NEW (no legacy counterpart; replaces the legacy totality by construction):
on every Lean tree `evalNode` terminates (never diverges), never throws, and
its only failure is the model fault `nonIntegral` from `level >= bound` on an
erased `frac`.  Proved by structural induction, from the unfolding equations
alone. -/
theorem evalNode_outcome {ε : Type} (t : Option Record_PNode) (p r : List JsString)
    (lv : Option JsNum) :
    (∃ b, (evalNode t p r lv : JsResult ε Bool) = pure b) ∨
      (evalNode t p r lv : JsResult ε Bool) = failModel .nonIntegral := by
  refine pnode_ind (fun t => (∃ b, (evalNode t p r lv : JsResult ε Bool) = pure b) ∨
      (evalNode t p r lv : JsResult ε Bool) = failModel .nonIntegral) ?_ ?_ t
  · exact Or.inl ⟨false, evalNode_none p r lv⟩
  · intro n ihl ihr
    rcases tag_cases n with ht | ht | ht | ht | ht | ⟨h1, h2, h3, h4, h5⟩
    · exact Or.inl ⟨_, evalNode_permission n p r lv ht⟩
    · exact Or.inl ⟨_, evalNode_role n p r lv ht⟩
    · cases lv with
      | none => exact Or.inl ⟨_, evalNode_levelGte_none n p r ht⟩
      | some v =>
        rw [evalNode_levelGte_some n p r v ht]
        exact ge_outcome v n.bound
    · rw [evalNode_allOf n p r lv ht]
      rcases ihl with ⟨a, ha⟩ | ha
      · rw [ha, pure_bind]
        cases a
        · exact Or.inl ⟨false, by simp⟩
        · simpa using ihr
      · rw [ha, failModel_bind]; exact Or.inr rfl
    · rw [evalNode_anyOf n p r lv ht]
      rcases ihl with ⟨a, ha⟩ | ha
      · rw [ha, pure_bind]
        cases a
        · simpa using ihr
        · exact Or.inl ⟨true, by simp⟩
      · rw [ha, failModel_bind]; exact Or.inr rfl
    · exact Or.inl ⟨_, evalNode_unknown n p r lv h1 h2 h3 h4 h5⟩

/-- `evalNode` never diverges on a Lean tree. -/
theorem evalNode_run_ne_none {ε : Type} (t : Option Record_PNode) (p r : List JsString)
    (lv : Option JsNum) : run (evalNode t p r lv : JsResult ε Bool) ≠ none := by
  rcases evalNode_outcome (ε := ε) t p r lv with ⟨b, h⟩ | h <;> rw [h] <;> simp

/-! ## Legacy theorems (restated over the emitted `JsResult` model) -/

/-- No policy, no grant — the fail-closed root, universal over the subject.
(legacy `evalNode_none_denies`; unchanged in content, for every error type ε and
any `level`, NaN included). -/
theorem evalNode_none_denies {ε : Type} (p ro : List JsString) (lv : Option JsNum) :
    (evalNode none p ro lv : JsResult ε Bool) = pure false := evalNode_none p ro lv

/-- AllOf decides exactly the conjunction of its children's decisions, when
both children evaluate ok (legacy `allOf_decides_conjunction`; the premises
replace the legacy totality — see D1 and `allOf_short_circuit`). -/
theorem allOf_decides_conjunction {ε : Type} (k : JsString) (b : JsNum)
    (l r : Option Record_PNode) (p ro : List JsString) (lv : Option JsNum) (x y : Bool)
    (hl : (evalNode l p ro lv : JsResult ε Bool) = pure x)
    (hr : (evalNode r p ro lv : JsResult ε Bool) = pure y) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "allOf" }) p ro lv : JsResult ε Bool)
      = pure (x && y) := by
  rw [evalNode_allOf _ _ _ _ rfl]
  simp only [hl, pure_bind]
  cases x <;> simp [hr]

/-- AnyOf decides exactly the disjunction of its children's decisions, when
both children evaluate ok (legacy `anyOf_decides_disjunction`). -/
theorem anyOf_decides_disjunction {ε : Type} (k : JsString) (b : JsNum)
    (l r : Option Record_PNode) (p ro : List JsString) (lv : Option JsNum) (x y : Bool)
    (hl : (evalNode l p ro lv : JsResult ε Bool) = pure x)
    (hr : (evalNode r p ro lv : JsResult ε Bool) = pure y) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "anyOf" }) p ro lv : JsResult ε Bool)
      = pure (x || y) := by
  rw [evalNode_anyOf _ _ _ _ rfl]
  simp only [hl, pure_bind]
  cases x <;> simp [hr]

/-- NEW, what the legacy `&&` theorem hid: AllOf is JS `&&`, so a `false` left
child decides `false` WITHOUT consulting the right child — which may fault or
be anything (no premise on `r` at all). -/
theorem allOf_short_circuit {ε : Type} (k : JsString) (b : JsNum)
    (l r : Option Record_PNode) (p ro : List JsString) (lv : Option JsNum)
    (hl : (evalNode l p ro lv : JsResult ε Bool) = pure false) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "allOf" }) p ro lv : JsResult ε Bool)
      = pure false := by
  rw [evalNode_allOf _ _ _ _ rfl]
  simp [hl]

/-- NEW: AnyOf with a `true` left child decides `true` without consulting the right. -/
theorem anyOf_short_circuit {ε : Type} (k : JsString) (b : JsNum)
    (l r : Option Record_PNode) (p ro : List JsString) (lv : Option JsNum)
    (hl : (evalNode l p ro lv : JsResult ε Bool) = pure true) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "anyOf" }) p ro lv : JsResult ε Bool)
      = pure true := by
  rw [evalNode_anyOf _ _ _ _ rfl]
  simp [hl]

/-- An AllOf with one denying (left) child denies, whatever the sibling holds
(legacy `allOf_denies_on_child_deny`; the sibling needs no premise). -/
theorem allOf_denies_on_child_deny {ε : Type} (k : JsString) (b : JsNum)
    (l r : Option Record_PNode) (p ro : List JsString) (lv : Option JsNum)
    (h : (evalNode l p ro lv : JsResult ε Bool) = pure false) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "allOf" }) p ro lv : JsResult ε Bool)
      = pure false := allOf_short_circuit k b l r p ro lv h

/-- An AnyOf with one granting (left) child grants, universal over the sibling
(legacy `anyOf_grants_on_child_grant`). -/
theorem anyOf_grants_on_child_grant {ε : Type} (k : JsString) (b : JsNum)
    (l r : Option Record_PNode) (p ro : List JsString) (lv : Option JsNum)
    (h : (evalNode l p ro lv : JsResult ε Bool) = pure true) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "anyOf" }) p ro lv : JsResult ε Bool)
      = pure true := anyOf_short_circuit k b l r p ro lv h

/-- The empty permission set cannot satisfy a permission leaf (legacy
`permission_leaf_denies_empty`; the leaf's bound and children are arbitrary). -/
theorem permission_leaf_denies_empty {ε : Type} (k : JsString) (b : JsNum)
    (l r : Option Record_PNode) (ro : List JsString) (lv : Option JsNum) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "permission" }) [] ro lv : JsResult ε Bool)
      = pure false := by
  rw [evalNode_permission _ _ _ _ rfl]; simp

/-- Holding exactly the asked key satisfies the permission leaf (legacy
`permission_leaf_grants_held`). -/
theorem permission_leaf_grants_held {ε : Type} (k : JsString) (b : JsNum)
    (l r : Option Record_PNode) (ro : List JsString) (lv : Option JsNum) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "permission" }) [k] ro lv : JsResult ε Bool)
      = pure true := by
  rw [evalNode_permission _ _ _ _ rfl]; simp

/-- The absent level attribute denies a level leaf — no resolution, no grant
(legacy `level_leaf_denies_absent`; every bound, NaN and `frac` included). -/
theorem level_leaf_denies_absent {ε : Type} (k : JsString) (b : JsNum)
    (l r : Option Record_PNode) (p ro : List JsString) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "levelGte" }) p ro none : JsResult ε Bool)
      = pure false :=
  evalNode_levelGte_none _ _ _ rfl

/-- The boundary: level exactly at the bound satisfies the gte leaf (legacy
`level_leaf_boundary_grants`).  Premise: the bound is neither NaN nor the
erased `frac` (D3); satisfiable, e.g. `b = .int 0`. -/
theorem level_leaf_boundary_grants {ε : Type} (k : JsString) (b : JsNum)
    (hn : b ≠ .nan) (hf : ∀ v, b ≠ .frac v)
    (l r : Option Record_PNode) (p ro : List JsString) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "levelGte" }) p ro (some b) : JsResult ε Bool)
      = pure true := by
  rw [evalNode_levelGte_some _ _ _ _ rfl]
  exact ge_refl_true b hn hf

/-- D3 witness: with a NaN bound a level leaf DENIES for every level
(`x >= NaN` is `false` in JS), including the "boundary" level NaN itself. -/
theorem level_leaf_nan_bound_denies {ε : Type} (k : JsString)
    (l r : Option Record_PNode) (p ro : List JsString) (v : JsNum) :
    (evalNode (some { bound := .nan, key := k, left := l, right := r, tag := JsString.ofUtf16 "levelGte" }) p ro (some v) : JsResult ε Bool)
      = pure false := by
  rw [evalNode_levelGte_some _ _ _ _ rfl]
  cases v <;> simp [JsNum.ge, JsNum.le, pure, ExceptT.pure, ExceptT.mk]

/-- D3 witness: with an erased-`frac` bound and an integral level the leaf leaves
the model (`nonIntegral`), where the legacy `Nat` model always answered. -/
theorem level_leaf_frac_bound_faults {ε : Type} (k : JsString)
    (l r : Option Record_PNode) (p ro : List JsString) (i : Int) :
    (evalNode (some { bound := .frac .oneHalf, key := k, left := l, right := r, tag := JsString.ofUtf16 "levelGte" }) p ro (some (.int i)) : JsResult ε Bool)
      = failModel .nonIntegral := by
  rw [evalNode_levelGte_some _ _ _ _ rfl]
  simp [JsNum.ge, JsNum.le]

/-- An absent first child never grants under AllOf, whatever the second child
holds (legacy `evalNode_allOf_absent_left_denies`; no premise on `r`). -/
theorem evalNode_allOf_absent_left_denies {ε : Type} (r : Option Record_PNode) (k : JsString)
    (b : JsNum) (p ro : List JsString) (lv : Option JsNum) :
    (evalNode (some { bound := b, key := k, left := none, right := r, tag := JsString.ofUtf16 "allOf" }) p ro lv : JsResult ε Bool)
      = pure false :=
  allOf_short_circuit k b none r p ro lv (evalNode_none p ro lv)

/-- An absent second child never grants under AllOf (legacy
`evalNode_allOf_absent_right_denies`): when the left child evaluates ok the
result is `false`. -/
theorem evalNode_allOf_absent_right_denies {ε : Type} (l : Option Record_PNode) (k : JsString)
    (b : JsNum) (p ro : List JsString) (lv : Option JsNum) (x : Bool)
    (hl : (evalNode l p ro lv : JsResult ε Bool) = pure x) :
    (evalNode (some { bound := b, key := k, left := l, right := none, tag := JsString.ofUtf16 "allOf" }) p ro lv : JsResult ε Bool)
      = pure false := by
  have := allOf_decides_conjunction k b l none p ro lv x false hl (evalNode_none p ro lv)
  simpa using this

/-- Without the premise on `l` the same node still NEVER GRANTS: it is `false`,
a model fault, or (never here) divergence; it is not `pure true`. -/
theorem evalNode_allOf_absent_right_never_grants {ε : Type} (l : Option Record_PNode)
    (k : JsString) (b : JsNum) (p ro : List JsString) (lv : Option JsNum) :
    (evalNode (some { bound := b, key := k, left := l, right := none, tag := JsString.ofUtf16 "allOf" }) p ro lv : JsResult ε Bool)
      ≠ pure true := by
  intro h
  rw [evalNode_allOf _ _ _ _ rfl, bind_eq_pure_iff] at h
  obtain ⟨a, _, ha⟩ := h
  cases a <;> simp [evalNode_none] at ha

/-- AnyOf with an absent left child defers exactly to the right child — the
absent port cannot contribute a grant (legacy `evalNode_anyOf_absent_left_defers`;
an equality of `JsResult`s, so faults defer too). -/
theorem evalNode_anyOf_absent_left_defers {ε : Type} (r : Option Record_PNode) (k : JsString)
    (b : JsNum) (p ro : List JsString) (lv : Option JsNum) :
    (evalNode (some { bound := b, key := k, left := none, right := r, tag := JsString.ofUtf16 "anyOf" }) p ro lv : JsResult ε Bool)
      = evalNode r p ro lv := by
  rw [evalNode_anyOf _ _ _ _ rfl]
  simp [evalNode_none]

/-- D4: an unrecognised tag denies. -/
theorem evalNode_unknown_tag_denies {ε : Type} (n : Record_PNode) (p ro : List JsString)
    (lv : Option JsNum)
    (h1 : n.tag ≠ JsString.ofUtf16 "permission") (h2 : n.tag ≠ JsString.ofUtf16 "role")
    (h3 : n.tag ≠ JsString.ofUtf16 "levelGte") (h4 : n.tag ≠ JsString.ofUtf16 "allOf")
    (h5 : n.tag ≠ JsString.ofUtf16 "anyOf") :
    (evalNode (some n) p ro lv : JsResult ε Bool) = pure false :=
  evalNode_unknown n p ro lv h1 h2 h3 h4 h5

/-! ### Fault-freedom: the premise the monotonicity theorems need (D2) -/

/-- The evaluation of the tree under level `lv` cannot hit the model fault: every
`levelGte` leaf's comparison `v >= bound` is ok for the resolved level `v`.
Composite nodes (`allOf`/`anyOf`) require both children fault-free.  Satisfiable
(and non-vacuous): every tree under an unresolved level (`faultFree_of_level_none`),
and every tree whose bounds are integral under an integral level. -/
inductive FaultFree (lv : Option JsNum) : Option Record_PNode → Prop
  | none : FaultFree lv none
  | leaf (n : Record_PNode) (hna : n.tag ≠ JsString.ofUtf16 "allOf")
      (hno : n.tag ≠ JsString.ofUtf16 "anyOf")
      (hge : n.tag = JsString.ofUtf16 "levelGte" →
        ∀ v, lv = some v → ∃ x, (JsNum.ge v n.bound : JsResult TslValue Bool) = pure x) :
      FaultFree lv (some n)
  | node (n : Record_PNode)
      (hc : n.tag = JsString.ofUtf16 "allOf" ∨ n.tag = JsString.ofUtf16 "anyOf")
      (hl : FaultFree lv n.left) (hr : FaultFree lv n.right) : FaultFree lv (some n)

/-- Under an unresolved level every tree is fault-free (no `>=` is ever run). -/
theorem faultFree_of_level_none (t : Option Record_PNode) : FaultFree none t := by
  refine pnode_ind (FaultFree none) FaultFree.none ?_ t
  intro n ihl ihr
  by_cases h1 : n.tag = JsString.ofUtf16 "allOf"
  · exact FaultFree.node n (Or.inl h1) ihl ihr
  by_cases h2 : n.tag = JsString.ofUtf16 "anyOf"
  · exact FaultFree.node n (Or.inr h2) ihl ihr
  exact FaultFree.leaf n h1 h2 (by intro _ v hv; cases hv)

/-- A fault-free tree evaluates ok for EVERY permission and role set. -/
theorem FaultFree.ok {lv : Option JsNum} {t : Option Record_PNode} (hff : FaultFree lv t)
    (p r : List JsString) : ∃ b, (evalNode t p r lv : JsResult TslValue Bool) = pure b := by
  induction hff with
  | none => exact ⟨false, evalNode_none p r lv⟩
  | leaf n hna hno hge =>
    rcases tag_cases n with ht | ht | ht | ht | ht | ⟨h1, h2, h3, h4, h5⟩
    · exact ⟨_, evalNode_permission n p r lv ht⟩
    · exact ⟨_, evalNode_role n p r lv ht⟩
    · cases lv with
      | none => exact ⟨_, evalNode_levelGte_none n p r ht⟩
      | some v =>
        rw [evalNode_levelGte_some n p r v ht]
        exact hge ht v rfl
    · exact absurd ht hna
    · exact absurd ht hno
    · exact ⟨_, evalNode_unknown n p r lv h1 h2 h3 h4 h5⟩
  | node n hc hl hr ihl ihr =>
    obtain ⟨a, ha⟩ := ihl
    obtain ⟨c, hc'⟩ := ihr
    rcases hc with ht | ht
    · rw [evalNode_allOf n p r lv ht, ha, pure_bind]
      cases a <;> simp [hc']
    · rw [evalNode_anyOf n p r lv ht, ha, pure_bind]
      cases a <;> simp [hc']

/-- **General permission monotonicity** (legacy `evalNode_permission_monotone`):
growing the permission set never flips a grant to a non-grant, for every
FAULT-FREE tree and every `level` (D2: false without the premise).  Structural
induction over the `FaultFree` derivation, using the JS short-circuit
equations. -/
theorem evalNode_permission_monotone {lv : Option JsNum} {t : Option Record_PNode}
    (hff : FaultFree lv t) (p1 p2 ro : List JsString) (hsub : ∀ k, k ∈ p1 → k ∈ p2)
    (h : (evalNode t p1 ro lv : JsResult TslValue Bool) = pure true) :
    (evalNode t p2 ro lv : JsResult TslValue Bool) = pure true := by
  induction hff with
  | none => rw [evalNode_none] at h ⊢; exact h
  | leaf n hna hno hge =>
    rcases tag_cases n with ht | ht | ht | ht | ht | ⟨h1, h2, h3, h4, h5⟩
    · rw [evalNode_permission n _ _ _ ht] at h ⊢
      simp only [pure_inj, decide_eq_true_eq] at h ⊢
      exact hsub _ h
    · rw [evalNode_role n _ _ _ ht] at h ⊢; exact h
    · cases lv with
      | none => rw [evalNode_levelGte_none n _ _ ht] at h ⊢; exact h
      | some v => rw [evalNode_levelGte_some n _ _ _ ht] at h ⊢; exact h
    · exact absurd ht hna
    · exact absurd ht hno
    · rw [evalNode_unknown n _ _ _ h1 h2 h3 h4 h5] at h; simp at h
  | node n hc hl hr ihl ihr =>
    rcases hc with ht | ht
    · rw [evalNode_allOf n _ _ _ ht, bind_eq_pure_iff] at h
      rw [evalNode_allOf n _ _ _ ht, bind_eq_pure_iff]
      obtain ⟨a, hla, hra⟩ := h
      cases a with
      | false => simp at hra
      | true =>
        simp only [ite_true] at hra
        exact ⟨true, ihl hla, by simpa using ihr hra⟩
    · rw [evalNode_anyOf n _ _ _ ht, bind_eq_pure_iff] at h
      rw [evalNode_anyOf n _ _ _ ht, bind_eq_pure_iff]
      obtain ⟨a, hla, hra⟩ := h
      obtain ⟨a', hla'⟩ := hl.ok p2 ro
      cases a with
      | true => exact ⟨true, ihl hla, by simp⟩
      | false =>
        simp only [Bool.false_eq_true, ite_false] at hra
        cases a' with
        | true => exact ⟨true, hla', by simp⟩
        | false => exact ⟨false, hla', by simpa using ihr hra⟩

/-- **General role monotonicity** (legacy `evalNode_role_monotone`), the mirror
over the role set; same premise. -/
theorem evalNode_role_monotone {lv : Option JsNum} {t : Option Record_PNode}
    (hff : FaultFree lv t) (p r1 r2 : List JsString) (hsub : ∀ k, k ∈ r1 → k ∈ r2)
    (h : (evalNode t p r1 lv : JsResult TslValue Bool) = pure true) :
    (evalNode t p r2 lv : JsResult TslValue Bool) = pure true := by
  induction hff with
  | none => rw [evalNode_none] at h ⊢; exact h
  | leaf n hna hno hge =>
    rcases tag_cases n with ht | ht | ht | ht | ht | ⟨h1, h2, h3, h4, h5⟩
    · rw [evalNode_permission n _ _ _ ht] at h ⊢; exact h
    · rw [evalNode_role n _ _ _ ht] at h ⊢
      simp only [pure_inj, decide_eq_true_eq] at h ⊢
      exact hsub _ h
    · cases lv with
      | none => rw [evalNode_levelGte_none n _ _ ht] at h ⊢; exact h
      | some v => rw [evalNode_levelGte_some n _ _ _ ht] at h ⊢; exact h
    · exact absurd ht hna
    · exact absurd ht hno
    · rw [evalNode_unknown n _ _ _ h1 h2 h3 h4 h5] at h; simp at h
  | node n hc hl hr ihl ihr =>
    rcases hc with ht | ht
    · rw [evalNode_allOf n _ _ _ ht, bind_eq_pure_iff] at h
      rw [evalNode_allOf n _ _ _ ht, bind_eq_pure_iff]
      obtain ⟨a, hla, hra⟩ := h
      cases a with
      | false => simp at hra
      | true =>
        simp only [ite_true] at hra
        exact ⟨true, ihl hla, by simpa using ihr hra⟩
    · rw [evalNode_anyOf n _ _ _ ht, bind_eq_pure_iff] at h
      rw [evalNode_anyOf n _ _ _ ht, bind_eq_pure_iff]
      obtain ⟨a, hla, hra⟩ := h
      obtain ⟨a', hla'⟩ := hl.ok p r2
      cases a with
      | true => exact ⟨true, ihl hla, by simp⟩
      | false =>
        simp only [Bool.false_eq_true, ite_false] at hra
        cases a' with
        | true => exact ⟨true, hla', by simp⟩
        | false => exact ⟨false, hla', by simpa using ihr hra⟩

/-- **General level monotonicity** (legacy `evalNode_level_monotone`, the
Option-aware refinement form): if `lv2` resolves whenever `lv1` does, to a value
`>=` (JS `<=`) the first, then a grant under `lv1` is a grant under `lv2`.  The
tree must be fault-free under the LARGER level `lv2` (D2); the JS `<=` premise
replaces `b1 ≤ b2` on `Nat` (NaN and `frac` cannot satisfy it). -/
theorem evalNode_level_monotone {lv2 : Option JsNum} {t : Option Record_PNode}
    (hff : FaultFree lv2 t) (p ro : List JsString) (lv1 : Option JsNum)
    (hsub : ∀ v1, lv1 = some v1 →
      ∃ v2, lv2 = some v2 ∧ (JsNum.le v1 v2 : JsResult TslValue Bool) = pure true)
    (h : (evalNode t p ro lv1 : JsResult TslValue Bool) = pure true) :
    (evalNode t p ro lv2 : JsResult TslValue Bool) = pure true := by
  induction hff with
  | none => rw [evalNode_none] at h ⊢; exact h
  | leaf n hna hno hge =>
    rcases tag_cases n with ht | ht | ht | ht | ht | ⟨h1, h2, h3, h4, h5⟩
    · rw [evalNode_permission n _ _ _ ht] at h ⊢; exact h
    · rw [evalNode_role n _ _ _ ht] at h ⊢; exact h
    · cases lv1 with
      | none => rw [evalNode_levelGte_none n _ _ ht] at h; simp at h
      | some v1 =>
        obtain ⟨v2, hv2, hle⟩ := hsub v1 rfl
        subst hv2
        rw [evalNode_levelGte_some n _ _ _ ht] at h ⊢
        exact le_trans_true _ _ _ h hle
    · exact absurd ht hna
    · exact absurd ht hno
    · rw [evalNode_unknown n _ _ _ h1 h2 h3 h4 h5] at h; simp at h
  | node n hc hl hr ihl ihr =>
    rcases hc with ht | ht
    · rw [evalNode_allOf n _ _ _ ht, bind_eq_pure_iff] at h
      rw [evalNode_allOf n _ _ _ ht, bind_eq_pure_iff]
      obtain ⟨a, hla, hra⟩ := h
      cases a with
      | false => simp at hra
      | true =>
        simp only [ite_true] at hra
        exact ⟨true, ihl hla, by simpa using ihr hra⟩
    · rw [evalNode_anyOf n _ _ _ ht, bind_eq_pure_iff] at h
      rw [evalNode_anyOf n _ _ _ ht, bind_eq_pure_iff]
      obtain ⟨a, hla, hra⟩ := h
      obtain ⟨a', hla'⟩ := hl.ok p ro
      cases a with
      | true => exact ⟨true, ihl hla, by simp⟩
      | false =>
        simp only [Bool.false_eq_true, ite_false] at hra
        cases a' with
        | true => exact ⟨true, hla', by simp⟩
        | false => exact ⟨false, hla', by simpa using ihr hra⟩

/-- **Branch reordering** (legacy `evalNode_allOf_commutes`, the ADR-QD-026
answer-invariance): swapping AllOf's children keeps the decision, for children
that evaluate ok (D1).  The legacy `k` parameter was unused and is dropped. -/
theorem evalNode_allOf_commutes {ε : Type} (k : JsString) (b : JsNum)
    (l r : Option Record_PNode) (p ro : List JsString) (lv : Option JsNum) (x y : Bool)
    (hl : (evalNode l p ro lv : JsResult ε Bool) = pure x)
    (hr : (evalNode r p ro lv : JsResult ε Bool) = pure y) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "allOf" }) p ro lv : JsResult ε Bool)
      = evalNode (some { bound := b, key := k, left := r, right := l, tag := JsString.ofUtf16 "allOf" }) p ro lv := by
  rw [allOf_decides_conjunction k b l r p ro lv x y hl hr,
    allOf_decides_conjunction k b r l p ro lv y x hr hl, Bool.and_comm]

/-- AnyOf likewise (legacy `evalNode_anyOf_commutes`). -/
theorem evalNode_anyOf_commutes {ε : Type} (k : JsString) (b : JsNum)
    (l r : Option Record_PNode) (p ro : List JsString) (lv : Option JsNum) (x y : Bool)
    (hl : (evalNode l p ro lv : JsResult ε Bool) = pure x)
    (hr : (evalNode r p ro lv : JsResult ε Bool) = pure y) :
    (evalNode (some { bound := b, key := k, left := l, right := r, tag := JsString.ofUtf16 "anyOf" }) p ro lv : JsResult ε Bool)
      = evalNode (some { bound := b, key := k, left := r, right := l, tag := JsString.ofUtf16 "anyOf" }) p ro lv := by
  rw [anyOf_decides_disjunction k b l r p ro lv x y hl hr,
    anyOf_decides_disjunction k b r l p ro lv y x hr hl, Bool.or_comm]

/-- D1 witness: commutation is NOT unconditional for the emitted function.  With a
left child that faults (a `frac` level bound under an integral level) and an
absent right child, `allOf l none` faults while `allOf none l` denies. -/
theorem allOf_commutes_fails_without_ok_premise :
    let l : Option Record_PNode :=
      some { bound := .frac .oneHalf, key := JsString.ofUtf16 "", left := none, right := none, tag := JsString.ofUtf16 "levelGte" }
    (evalNode (some { bound := .int 0, key := JsString.ofUtf16 "", left := l, right := none, tag := JsString.ofUtf16 "allOf" })
        [] [] (some (.int 0)) : JsResult TslValue Bool) = failModel .nonIntegral ∧
    (evalNode (some { bound := .int 0, key := JsString.ofUtf16 "", left := none, right := l, tag := JsString.ofUtf16 "allOf" })
        [] [] (some (.int 0)) : JsResult TslValue Bool) = pure false := by
  intro l
  constructor
  · rw [evalNode_allOf _ _ _ _ rfl]
    have : (evalNode l [] [] (some (.int 0)) : JsResult TslValue Bool) = failModel .nonIntegral :=
      level_leaf_frac_bound_faults _ _ _ _ _ 0
    simp only [this, failModel_bind]
  · exact evalNode_allOf_absent_left_denies _ _ _ _ _ _

/-- Duplicating a child under AllOf changes nothing (legacy
`evalNode_allOf_idempotent`); holds unconditionally, faults and all. -/
theorem evalNode_allOf_idempotent {ε : Type} (t : Option Record_PNode) (k : JsString) (b : JsNum)
    (p ro : List JsString) (lv : Option JsNum) :
    (evalNode (some { bound := b, key := k, left := t, right := t, tag := JsString.ofUtf16 "allOf" }) p ro lv : JsResult ε Bool)
      = evalNode t p ro lv := by
  rw [evalNode_allOf _ _ _ _ rfl]
  show ((evalNode t p ro lv : JsResult ε Bool) >>= fun a => if a then evalNode t p ro lv else pure false) = _
  rcases evalNode_outcome (ε := ε) t p ro lv with ⟨a, ha⟩ | ha
  · rw [ha, pure_bind]; cases a <;> simp
  · rw [ha, failModel_bind]

/-! ## Satisfiability of the premises (scratch witnesses, kept as theorems) -/

/-- The `hl`/`hr` premises of the composition theorems are satisfiable: a held
permission leaf evaluates ok to `true`, and (by `level_leaf_denies_absent`) a
level leaf without a level evaluates ok to `false`. -/
theorem premises_satisfiable {ε : Type} :
    (evalNode (some { bound := .int 0, key := JsString.ofUtf16 "a", left := none, right := none, tag := JsString.ofUtf16 "permission" })
        [JsString.ofUtf16 "a"] [] none : JsResult ε Bool) = pure true ∧
    (evalNode (some { bound := .int 0, key := JsString.ofUtf16 "", left := none, right := none, tag := JsString.ofUtf16 "levelGte" })
        [] [] none : JsResult ε Bool) = pure false :=
  ⟨permission_leaf_grants_held _ _ _ _ _ _, level_leaf_denies_absent _ _ _ _ _ _⟩

/-- The boundary premise `b ≠ nan ∧ b ≠ frac` is satisfiable, and the leaf then
really grants. -/
theorem boundary_premise_satisfiable {ε : Type} :
    (evalNode (some { bound := .int 0, key := JsString.ofUtf16 "", left := none, right := none, tag := JsString.ofUtf16 "levelGte" })
        [] [] (some (.int 0)) : JsResult ε Bool) = pure true :=
  level_leaf_boundary_grants _ _ (by simp) (by simp) _ _ _ _

/-- The `FaultFree` premise is satisfiable for a level that resolves: a level leaf
with integral bound under an integral level. -/
theorem faultFree_satisfiable :
    FaultFree (some (.int 0))
      (some { bound := .int 3, key := JsString.ofUtf16 "", left := none, right := none, tag := JsString.ofUtf16 "levelGte" }) :=
  FaultFree.leaf _ (by decide) (by decide)
    (by intro _ v hv; cases hv; exact ⟨_, rfl⟩)

/-- D2: permission monotonicity is FALSE for the emitted function without the
fault-freedom premise.  `anyOf (allOf (permission "a") (levelGte frac)) (permission "b")`
under the integral level 0: with permissions `["b"]` the AllOf denies at its first
child and the AnyOf grants through `"b"`; growing the set to `["a", "b"]` lets the
AllOf reach the `frac` bound, which leaves the model, and the whole walk faults.
(The legacy `Nat` model could not express this: `>=` on `Nat` never faults.) -/
theorem permission_monotone_fails_without_fault_freedom :
    let leafA : Option Record_PNode :=
      some { bound := .int 0, key := JsString.ofUtf16 "a", left := none, right := none, tag := JsString.ofUtf16 "permission" }
    let bad : Option Record_PNode :=
      some { bound := .frac .oneHalf, key := JsString.ofUtf16 "", left := none, right := none, tag := JsString.ofUtf16 "levelGte" }
    let leafB : Option Record_PNode :=
      some { bound := .int 0, key := JsString.ofUtf16 "b", left := none, right := none, tag := JsString.ofUtf16 "permission" }
    let allOfAB : Option Record_PNode :=
      some { bound := .int 0, key := JsString.ofUtf16 "", left := leafA, right := bad, tag := JsString.ofUtf16 "allOf" }
    let tree : Option Record_PNode :=
      some { bound := .int 0, key := JsString.ofUtf16 "", left := allOfAB, right := leafB, tag := JsString.ofUtf16 "anyOf" }
    (evalNode tree [JsString.ofUtf16 "b"] [] (some (.int 0)) : JsResult TslValue Bool) = pure true ∧
    (evalNode tree [JsString.ofUtf16 "a", JsString.ofUtf16 "b"] [] (some (.int 0))
        : JsResult TslValue Bool) = failModel .nonIntegral := by
  intro leafA bad leafB allOfAB tree
  have hb : JsString.ofUtf16 "a" ≠ JsString.ofUtf16 "b" := by decide
  have hbad' : (evalNode bad [JsString.ofUtf16 "a", JsString.ofUtf16 "b"] [] (some (.int 0))
      : JsResult TslValue Bool) = failModel .nonIntegral := level_leaf_frac_bound_faults _ _ _ _ _ 0
  constructor
  · have hA : (evalNode leafA [JsString.ofUtf16 "b"] [] (some (.int 0)) : JsResult TslValue Bool)
        = pure false := by
      rw [evalNode_permission _ _ _ _ rfl]; simp [hb]
    have hAll := allOf_short_circuit (JsString.ofUtf16 "") (.int 0) leafA bad
      [JsString.ofUtf16 "b"] [] (some (.int 0)) hA
    have hB : (evalNode leafB [JsString.ofUtf16 "b"] [] (some (.int 0)) : JsResult TslValue Bool)
        = pure true := by
      rw [evalNode_permission _ _ _ _ rfl]; simp
    have := anyOf_decides_disjunction (JsString.ofUtf16 "") (.int 0) allOfAB leafB
      [JsString.ofUtf16 "b"] [] (some (.int 0)) false true hAll hB
    simpa using this
  · have hA : (evalNode leafA [JsString.ofUtf16 "a", JsString.ofUtf16 "b"] [] (some (.int 0))
        : JsResult TslValue Bool) = pure true := by
      rw [evalNode_permission _ _ _ _ rfl]; simp
    have hAll : (evalNode allOfAB [JsString.ofUtf16 "a", JsString.ofUtf16 "b"] [] (some (.int 0))
        : JsResult TslValue Bool) = failModel .nonIntegral := by
      rw [evalNode_allOf _ _ _ _ rfl]
      show ((evalNode leafA _ _ _ : JsResult TslValue Bool) >>= fun a =>
        if a then evalNode bad _ _ _ else pure false) = _
      rw [hA, pure_bind]; simpa using hbad'
    rw [evalNode_anyOf _ _ _ _ rfl]
    show ((evalNode allOfAB _ _ _ : JsResult TslValue Bool) >>= fun a =>
      if a then pure true else evalNode leafB _ _ _) = _
    rw [hAll, failModel_bind]

end TsLeanProofs.DecisionFold
