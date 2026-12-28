import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.MatcherRefs

/-!
# MatcherRefs — proofs over the GENERATED corpus (T-P2-11i)

Theorems about the emitted `TsLeanCorpus.Apps.MatcherRefs.referencesTag`
(INV-QD-011; fixtures/apps/matcher-refs.ts): qadi's `Matcher.ts`
`referencesRef` walker, flattened to one recursive `Record_MNode`.

## What is emitted (read first)

* `Record_MNode` is a nominal self-recursive `structure`
  `{ tag refTag : JsString, inner : Option Record_MNode }`.  The node kind is an
  ordinary string FIELD; every statement below reads it from the field value
  (`n.tag = JsString.ofUtf16 "eq"`), never from a Lean type.
* `referencesTag` is a `partial_fixpoint` over `JsResult ε Bool`, generic in the
  fault type `ε`.  Lean exposes only its unfolding equation and fixpoint
  induction, no computation rule and no termination proof.  Everything below is
  derived from the unfolding equation and structural induction over the tree
  (`mnode_ind`).  A Lean `Record_MNode` is a finite tree, so the walk does
  terminate on it (`referencesTag_total`); a cyclic JS object graph is not a
  Lean value and is out of the model.
* No array method, no number, no external: the function only compares strings
  (`JsString` `===` is `JsString` equality) and follows `inner`.  It never
  faults and never throws, so every result is `pure b`.
* `Matcher`/`ValueRef` of `apps/matcher-union.ts` are refused by the front-end
  (E101/E103) and are NOT claimed; this module is the flattened stand-in.

## Divergences from the legacy theorems (details in the T-P2-11i report)

* R1: the legacy `Nat`-free `String` tags become `JsString` and the result a
  `JsResult ε Bool`; the equalities are stated as `= pure b` for every `ε`.
* R2: `references_other_leaf_false` is strictly stronger than the legacy
  statement: it holds for a node with ANY `inner` (legacy fixed `none`), since
  the emitted `return false` row ignores `inner`.
-/

namespace TsLeanProofs.MatcherRefs

open TsLean TsLean.Spec TsLeanCorpus.Apps.MatcherRefs

attribute [local simp] TsLean.Spec.pure_inj

/-! ## Structural induction over the tree -/

/-- Structural induction over `Option Record_MNode` (the nested inductive has
no usable `induction` motive for the `Option` position, so induct on `sizeOf`). -/
theorem mnode_ind (P : Option Record_MNode → Prop) (hnone : P none)
    (hsome : ∀ n : Record_MNode, P n.inner → P (some n)) : ∀ t, P t := by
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
      | mk tag refTag inner =>
        apply hsome
        apply ih; simp at h ⊢; omega

private theorem ne_eq_wrap : JsString.ofUtf16 "wrap" ≠ JsString.ofUtf16 "eq" := by decide
private theorem ne_neq_wrap : JsString.ofUtf16 "wrap" ≠ JsString.ofUtf16 "neq" := by decide
private theorem ne_dom_wrap : JsString.ofUtf16 "wrap" ≠ JsString.ofUtf16 "dominates" := by decide

/-- JS `===` on strings is decidable `JsString` equality. -/
theorem beq_dec (a b : JsString) : (a == b) = decide (a = b) := by
  by_cases h : a = b <;> simp [h]

/-! ## Unfolding equations, one per tag (tag read from the field value) -/

/-- An absent node never references anything (legacy `references_none`). -/
theorem references_none {ε : Type} (leafTag : JsString) :
    (referencesTag none leafTag : JsResult ε Bool) = pure false := by
  rw [referencesTag]; simp

/-- An `"eq"` leaf references `leafTag` exactly when its own ref names it
(legacy `references_eq_iff`; string `===` is `JsString` equality). -/
theorem references_eq {ε : Type} (n : Record_MNode) (leafTag : JsString)
    (h : n.tag = JsString.ofUtf16 "eq") :
    (referencesTag (some n) leafTag : JsResult ε Bool) = pure (decide (n.refTag = leafTag)) := by
  rw [referencesTag]; simp [h, beq_dec]

/-- An `"neq"` leaf references `leafTag` exactly when its own ref names it
(legacy `references_neq_iff`). -/
theorem references_neq {ε : Type} (n : Record_MNode) (leafTag : JsString)
    (h : n.tag = JsString.ofUtf16 "neq") :
    (referencesTag (some n) leafTag : JsResult ε Bool) = pure (decide (n.refTag = leafTag)) := by
  rw [referencesTag]; simp [h, beq_dec]

/-- A `"dominates"` leaf references `leafTag` exactly when its own ref names it
(legacy `references_dominates_iff`). -/
theorem references_dominates {ε : Type} (n : Record_MNode) (leafTag : JsString)
    (h : n.tag = JsString.ofUtf16 "dominates") :
    (referencesTag (some n) leafTag : JsResult ε Bool) = pure (decide (n.refTag = leafTag)) := by
  rw [referencesTag]; simp [h, beq_dec]

/-- The `"wrap"` composite asks its one child the same question, whatever the
child (including an absent one) — legacy `references_wrap_defers`, stated for a
node with any `refTag`. -/
theorem references_wrap {ε : Type} (n : Record_MNode) (leafTag : JsString)
    (h : n.tag = JsString.ofUtf16 "wrap") :
    (referencesTag (some n) leafTag : JsResult ε Bool) = referencesTag n.inner leafTag := by
  rw [referencesTag]; simp [Option.getDM, h, ne_eq_wrap, ne_neq_wrap, ne_dom_wrap]

/-- Any tag outside `eq`/`neq`/`dominates`/`wrap` references nothing (legacy
`references_other_leaf_false`, stronger: any `inner`, any `refTag`). -/
theorem references_other_leaf_false {ε : Type} (n : Record_MNode) (leafTag : JsString)
    (h1 : n.tag ≠ JsString.ofUtf16 "eq") (h2 : n.tag ≠ JsString.ofUtf16 "neq")
    (h3 : n.tag ≠ JsString.ofUtf16 "dominates") (h4 : n.tag ≠ JsString.ofUtf16 "wrap") :
    (referencesTag (some n) leafTag : JsResult ε Bool) = pure false := by
  rw [referencesTag]; simp [Option.getDM, h1, h2, h3, h4]

/-! ## Legacy statements in constructor form -/

/-- Legacy `references_eq_iff` verbatim shape: the literal `eq` node. -/
theorem references_eq_iff {ε : Type} (refTag leafTag : JsString) :
    (referencesTag (some ({ tag := JsString.ofUtf16 "eq", refTag := refTag, inner := none } : Record_MNode)) leafTag
      : JsResult ε Bool) = pure (decide (refTag = leafTag)) :=
  references_eq _ _ rfl

theorem references_neq_iff {ε : Type} (refTag leafTag : JsString) :
    (referencesTag (some ({ tag := JsString.ofUtf16 "neq", refTag := refTag, inner := none } : Record_MNode)) leafTag
      : JsResult ε Bool) = pure (decide (refTag = leafTag)) :=
  references_neq _ _ rfl

theorem references_dominates_iff {ε : Type} (refTag leafTag : JsString) :
    (referencesTag (some ({ tag := JsString.ofUtf16 "dominates", refTag := refTag, inner := none } : Record_MNode)) leafTag
      : JsResult ε Bool) = pure (decide (refTag = leafTag)) :=
  references_dominates _ _ rfl

/-- Legacy `references_wrap_defers` verbatim shape. -/
theorem references_wrap_defers {ε : Type} (inner : Option Record_MNode) (refTag leafTag : JsString) :
    (referencesTag (some ({ tag := JsString.ofUtf16 "wrap", refTag := refTag, inner := inner } : Record_MNode)) leafTag
      : JsResult ε Bool) = referencesTag inner leafTag :=
  references_wrap _ _ rfl

/-- Three wraps around a leaf change nothing (legacy
`references_triple_wrap_defers`). -/
theorem references_triple_wrap_defers {ε : Type} (leaf : Option Record_MNode)
    (r1 r2 r3 leafTag : JsString) :
    (referencesTag
      (some ({ tag := JsString.ofUtf16 "wrap", refTag := r1, inner := (some ({ tag := JsString.ofUtf16 "wrap", refTag := r2, inner := (some ({ tag := JsString.ofUtf16 "wrap", refTag := r3, inner := leaf } : Record_MNode)) } : Record_MNode)) } : Record_MNode))
      leafTag : JsResult ε Bool) = referencesTag leaf leafTag := by
  rw [references_wrap_defers, references_wrap_defers, references_wrap_defers]

/-- A wrap around a leaf that does reference `leafTag` still reports it
(legacy `references_wrap_of_matching_leaf`). -/
theorem references_wrap_of_matching_leaf {ε : Type} (refTag leafTag : JsString)
    (h : refTag = leafTag) :
    (referencesTag
      (some ({ tag := JsString.ofUtf16 "wrap", refTag := JsString.ofUtf16 "unused", inner := (some ({ tag := JsString.ofUtf16 "eq", refTag := refTag, inner := none } : Record_MNode)) } : Record_MNode)) leafTag
      : JsResult ε Bool) = pure true := by
  rw [references_wrap_defers, references_eq_iff]; simp [h]

/-! ## Totality and a closed characterization (new) -/

/-- The walk never faults, throws or diverges on a Lean tree: every result is
`pure b`. -/
theorem referencesTag_total {ε : Type} (leafTag : JsString) :
    ∀ m : Option Record_MNode, ∃ b, (referencesTag m leafTag : JsResult ε Bool) = pure b := by
  apply mnode_ind
  · exact ⟨false, references_none _⟩
  · intro n ih
    by_cases h1 : n.tag = JsString.ofUtf16 "eq"
    · exact ⟨_, references_eq n _ h1⟩
    by_cases h2 : n.tag = JsString.ofUtf16 "neq"
    · exact ⟨_, references_neq n _ h2⟩
    by_cases h3 : n.tag = JsString.ofUtf16 "dominates"
    · exact ⟨_, references_dominates n _ h3⟩
    by_cases h4 : n.tag = JsString.ofUtf16 "wrap"
    · obtain ⟨b, hb⟩ := ih
      exact ⟨b, (references_wrap n _ h4).trans hb⟩
    · exact ⟨false, references_other_leaf_false n _ h1 h2 h3 h4⟩

/-! ## Witnesses -/

/-- The walk is real (concrete): `wrap(neq "action")` references `"action"` and
does not reference `"resource"`. -/
theorem references_witness {ε : Type} :
    (referencesTag (some ({ tag := JsString.ofUtf16 "wrap", refTag := JsString.ofUtf16 "x", inner := (some ({ tag := JsString.ofUtf16 "neq", refTag := JsString.ofUtf16 "action", inner := none } : Record_MNode)) } : Record_MNode))
        (JsString.ofUtf16 "action") : JsResult ε Bool) = pure true
    ∧ (referencesTag (some ({ tag := JsString.ofUtf16 "wrap", refTag := JsString.ofUtf16 "x", inner := (some ({ tag := JsString.ofUtf16 "neq", refTag := JsString.ofUtf16 "action", inner := none } : Record_MNode)) } : Record_MNode))
        (JsString.ofUtf16 "resource") : JsResult ε Bool) = pure false := by
  rw [references_wrap_defers, references_wrap_defers, references_neq_iff, references_neq_iff]
  refine ⟨by simp, ?_⟩
  have : JsString.ofUtf16 "action" ≠ JsString.ofUtf16 "resource" := by decide
  simp [this]

end TsLeanProofs.MatcherRefs
