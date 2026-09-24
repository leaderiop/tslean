/-!
# DecisionFold — proof obligations for INV-QD-005/018 (decision tranche, CCR-EL-042)

Hand-authored proofs over the GENERATED model in `EL.DecisionFold`
(fixtures/apps/decision-fold.ts — the binary AllOf/AnyOf decision tree over
resolved leaves, deny by default). Checked unit = concatenation (Generated ++
this file) — see `effect-lean check`.

The differential (tests/differential/evaluate-decision.differential.test.ts)
drives the REAL qadi evaluate through its service lattice and asserts
outcome agreement on a fixed grid; these theorems carry the same semantics
for ALL states: the composites decide exactly as conjunction and disjunction
(the ADR-QD-026 answer-invariance at corpus level), and every default row —
no policy, empty permission set, absent attribute — denies.
-/

open EL.DecisionFold

/-- No policy, no grant — the fail-closed root, universal over the subject. -/
theorem evalNode_none_denies (p ro : List String) (lv : Option Nat) :
    evalNode none p ro lv = false := by simp [evalNode]

/-- AllOf decides exactly the conjunction of its children's decisions:
however the walk is scheduled, the answer is the boolean and. -/
theorem allOf_decides_conjunction (l r : Option PNode) (p ro : List String) (lv : Option Nat) :
    evalNode (some (PNode.mk "allOf" "" 0 l r)) p ro lv
      = (evalNode l p ro lv && evalNode r p ro lv) := by
  simp [evalNode]

/-- AnyOf decides exactly the disjunction of its children's decisions. -/
theorem anyOf_decides_disjunction (l r : Option PNode) (p ro : List String) (lv : Option Nat) :
    evalNode (some (PNode.mk "anyOf" "" 0 l r)) p ro lv
      = (evalNode l p ro lv || evalNode r p ro lv) := by
  simp [evalNode]

/-- An AllOf with one denying child denies, whatever the other child holds —
the short-circuit answer as a theorem, universal over the sibling. -/
theorem allOf_denies_on_child_deny (l r : Option PNode) (p ro : List String) (lv : Option Nat)
    (h : evalNode l p ro lv = false) :
    evalNode (some (PNode.mk "allOf" "" 0 l r)) p ro lv = false := by
  rw [allOf_decides_conjunction, h]
  simp

/-- An AnyOf with one granting child grants, universal over the sibling. -/
theorem anyOf_grants_on_child_grant (l r : Option PNode) (p ro : List String) (lv : Option Nat)
    (h : evalNode l p ro lv = true) :
    evalNode (some (PNode.mk "anyOf" "" 0 l r)) p ro lv = true := by
  rw [anyOf_decides_disjunction, h]
  simp

/-- The empty permission set cannot satisfy a permission leaf. -/
theorem permission_leaf_denies_empty (k : String) (ro : List String) (lv : Option Nat) :
    evalNode (some (PNode.mk "permission" k 0 none none)) [] ro lv = false := by
  simp [evalNode]

/-- Holding exactly the asked key satisfies the permission leaf. -/
theorem permission_leaf_grants_held (k : String) (ro : List String) (lv : Option Nat) :
    evalNode (some (PNode.mk "permission" k 0 none none)) [k] ro lv = true := by
  simp [evalNode]

/-- The absent level attribute denies a level leaf — no resolution, no grant. -/
theorem level_leaf_denies_absent (b : Nat) (p ro : List String) :
    evalNode (some (PNode.mk "levelGte" "" b none none)) p ro none = false := by
  simp [evalNode]

/-- The boundary: level exactly at the bound satisfies the gte leaf. -/
theorem level_leaf_boundary_grants (b : Nat) (p ro : List String) :
    evalNode (some (PNode.mk "levelGte" "" b none none)) p ro (some b) = true := by
  simp [evalNode]

/-- An absent first child never grants under AllOf, whatever the second
child holds — the fail-closed composition the corpus doc-comment promises,
for ALL second children and subjects. -/
theorem evalNode_allOf_absent_left_denies (r : Option PNode) (k : String) (p ro : List String)
    (lv : Option Nat) :
    evalNode (some (PNode.mk "allOf" k 0 none r)) p ro lv = false := by
  simp [evalNode]

/-- An absent second child never grants under AllOf. -/
theorem evalNode_allOf_absent_right_denies (l : Option PNode) (k : String) (p ro : List String)
    (lv : Option Nat) :
    evalNode (some (PNode.mk "allOf" k 0 l none)) p ro lv = false := by
  simp [evalNode]

/-- AnyOf with an absent left child defers exactly to the right child —
the absent port cannot contribute a grant. -/
theorem evalNode_anyOf_absent_left_defers (r : Option PNode) (k : String) (p ro : List String)
    (lv : Option Nat) :
    evalNode (some (PNode.mk "anyOf" k 0 none r)) p ro lv = evalNode r p ro lv := by
  simp [evalNode]

/-- **General permission monotonicity** (the first general tree invariant —
universal over ALL policy trees, proved by the auto-generated WF-recursion
induction `evalNode.induct`): growing the permission set never flips a grant
to a deny. Corollary of the leaf-level membership test and the composite
conjunction/disjunction decision-equations. -/
theorem evalNode_permission_monotone (t : Option PNode) (p1 p2 : List String) (ro : List String) (lv : Option Nat)
    (hsub : ∀ k : String, k ∈ p1 → k ∈ p2)
    (h : evalNode t p1 ro lv = true) :
    evalNode t p2 ro lv = true := by
  refine evalNode.induct (motive := fun t p ro lv =>
      (∀ k : String, k ∈ p → k ∈ p2) → evalNode t p ro lv = true → evalNode t p2 ro lv = true)
    ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ t p1 ro lv hsub h
  · intro p ro lv hsub' h'
    simp only [evalNode] at h' ⊢
    exact h'
  · simp_all [evalNode]
  · simp_all [evalNode]
  · intro t' p ro lv hn1 htag _hit hhit hsub h
    simp only [evalNode, hn1, htag, if_true, if_false, reduceIte] at h ⊢
    exact h
  · simp_all [evalNode]
  · intro t' p ro lv hn1 hn2 htag hisnone hsub h
    simp only [evalNode, hn1, hn2, htag, if_true, if_false, reduceIte] at h ⊢
    exact h
  · intro t' p ro lv hn1 hn2 htag hisnone hsub h
    simp only [evalNode, hn1, hn2, htag, if_true, if_false, reduceIte] at h ⊢
    exact h
  · intro t' p ro lv hn1 hn2 hn3 htag ihL ihR hsub h
    simp only [evalNode, hn1, hn2, hn3, htag, if_true, if_false, reduceIte] at h ⊢
    simp at h ⊢
    exact ⟨ihL hsub h.1, ihR hsub h.2⟩
  · intro t' p ro lv hn1 hn2 hn3 hn4 htag ihL ihR hsub h
    simp only [evalNode, hn1, hn2, hn3, hn4, htag, if_true, if_false, reduceIte] at h ⊢
    simp at h ⊢
    cases h with
    | inl hh => exact Or.inl (ihL hsub hh)
    | inr hh => exact Or.inr (ihR hsub hh)
  · intro t' p ro lv hn1 hn2 hn3 hn4 hn5 hsub h
    simp [evalNode, hn1, hn2, hn3, hn4, hn5] at h ⊢

/-- **General role monotonicity** — the mirror over the role spine: growing
the role set never flips a grant to a deny, for every tree. -/
theorem evalNode_role_monotone (t : Option PNode) (p : List String) (r1 r2 : List String) (lv : Option Nat)
    (hsub : ∀ k : String, k ∈ r1 → k ∈ r2)
    (h : evalNode t p r1 lv = true) :
    evalNode t p r2 lv = true := by
  refine evalNode.induct (motive := fun t _ r lv =>
      (∀ k : String, k ∈ r → k ∈ r2) → evalNode t p r lv = true → evalNode t p r2 lv = true)
    ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ t p r1 lv hsub h
  · intro _p r lv hsub' h'
    simp only [evalNode] at h' ⊢
    exact h'
  · simp_all [evalNode]
  · simp_all [evalNode]
  · intro t' p r lv hn1 htag _hit hhit hsub h
    have hnp : ¬("role" = "permission") := by decide
    have htr : ("role" = "role") = true := by decide
    simp only [evalNode, hnp, htag, htr, if_true, if_false, reduceIte] at h ⊢
    simp at h ⊢
    exact hsub t'.key h
  · simp_all [evalNode]
  · intro t' p r lv hn1 hn2 htag hisnone hsub h
    have hl : ¬("levelGte" = "permission") := by decide
    have hl2 : ¬("levelGte" = "role") := by decide
    have hlg : ("levelGte" = "levelGte") = true := by decide
    simp only [evalNode, hn1, hn2, htag, hl, hl2, hlg, hisnone, if_true, if_false, reduceIte] at h ⊢
    exact h
  · intro t' p r lv hn1 hn2 htag hisnone hsub h
    have hl : ¬("levelGte" = "permission") := by decide
    have hl2 : ¬("levelGte" = "role") := by decide
    have hlg : ("levelGte" = "levelGte") = true := by decide
    simp only [evalNode, hn1, hn2, htag, hl, hl2, hlg, hisnone, if_true, if_false, reduceIte] at h ⊢
    exact h
  · intro t' p r lv hn1 hn2 hn3 htag ihL ihR hsub h
    simp only [evalNode, hn1, hn2, hn3, htag, if_true, if_false, reduceIte] at h ⊢
    simp at h ⊢
    exact ⟨ihL hsub h.1, ihR hsub h.2⟩
  · intro t' p r lv hn1 hn2 hn3 hn4 htag ihL ihR hsub h
    simp only [evalNode, hn1, hn2, hn3, hn4, htag, if_true, if_false, reduceIte] at h ⊢
    simp at h ⊢
    cases h with
    | inl hh => exact Or.inl (ihL hsub hh)
    | inr hh => exact Or.inr (ihR hsub hh)
  · intro t' p r lv hn1 hn2 hn3 hn4 hn5 hsub h
    simp [evalNode, hn1, hn2, hn3, hn4, hn5] at h ⊢

/-- **Branch-reordering determinism** (the ADR-QD-026 answer-invariance, as a
theorem): swapping AllOf's children never changes the decision — the
composite decides by conjunction, which is order-blind. -/
theorem evalNode_allOf_commutes (k : String) (l r : Option PNode) (p ro : List String) (lv : Option Nat) :
    evalNode (some (PNode.mk "allOf" "" 0 l r)) p ro lv
      = evalNode (some (PNode.mk "allOf" "" 0 r l)) p ro lv := by
  rw [allOf_decides_conjunction, allOf_decides_conjunction, Bool.and_comm]

/-- AnyOf likewise: swapping children never changes the decision. -/
theorem evalNode_anyOf_commutes (k : String) (l r : Option PNode) (p ro : List String) (lv : Option Nat) :
    evalNode (some (PNode.mk "anyOf" "" 0 l r)) p ro lv
      = evalNode (some (PNode.mk "anyOf" "" 0 r l)) p ro lv := by
  rw [anyOf_decides_disjunction, anyOf_decides_disjunction, Bool.or_comm]

/-- Duplicating a child under AllOf changes nothing: the composite is
idempotent in each argument. -/
theorem evalNode_allOf_idempotent (t : Option PNode) (k : String) (p ro : List String) (lv : Option Nat) :
    evalNode (some (PNode.mk "allOf" "" 0 t t)) p ro lv = evalNode t p ro lv := by
  rw [allOf_decides_conjunction]
  cases t <;> simp

/-- **General level monotonicity** — the Option-aware refinement form: if
lv2 resolves whenever lv1 does and never smaller, then a grant under lv1 is
a grant under lv2, universal over ALL trees. A grant under an unresolved
lv1 comes from non-level leaves and transfers vacuously; a grant from a
level leaf transfers through the refinement hypothesis. -/
theorem evalNode_level_monotone (t : Option PNode) (p ro : List String) (lv1 lv2 : Option Nat)
    (hsub : ∀ b1 : Nat, lv1 = some b1 → ∃ b2 : Nat, lv2 = some b2 ∧ b1 ≤ b2)
    (h : evalNode t p ro lv1 = true) :
    evalNode t p ro lv2 = true := by
  refine evalNode.induct (motive := fun t p ro lv =>
      (∀ b1 : Nat, lv = some b1 → ∃ b2 : Nat, lv2 = some b2 ∧ b1 ≤ b2) → evalNode t p ro lv = true → evalNode t p ro lv2 = true)
    ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ t p ro lv1 hsub h
  · intro p ro lv hsub' h'
    simp only [evalNode] at h' ⊢
    exact h'
  · simp_all [evalNode]
  · simp_all [evalNode]
  · intro t' p ro lv hn1 htag _hit hhit hsub h
    simp only [evalNode, hn1, htag, if_true, if_false, reduceIte] at h ⊢
    exact h
  · simp_all [evalNode]
  · intro t' p ro lv hn1 hn2 htag hisnone hsub h
    have hnp : ¬("levelGte" = "permission") := by decide
    have hnr : ¬("levelGte" = "role") := by decide
    simp only [evalNode, hnp, hnr, htag, hisnone, if_true, if_false, reduceIte] at h
    simp at h
  · intro t' p ro lv hn1 hn2 htag hisnone hsub h
    have hnp : ¬("levelGte" = "permission") := by decide
    have hnr : ¬("levelGte" = "role") := by decide
    have hge : t'.bound ≤ lv.get! := by
      simp only [evalNode, hnp, hnr, htag, hisnone, if_true, if_false, reduceIte] at h
      simp at h
      exact h
    have hlv1 : lv = some lv.get! := by
      cases lv with
      | none => exact absurd rfl hisnone
      | some b => rfl
    obtain ⟨b2, hlv2, hle⟩ := hsub _ hlv1
    have hge2 : t'.bound ≤ b2 := Nat.le_trans hge hle
    simp only [evalNode, hnp, hnr, htag, hlv2, if_true, if_false, reduceIte]
    simpa using hge2
  · intro t' p ro lv hn1 hn2 hn3 htag ihL ihR hsub h
    simp only [evalNode, hn1, hn2, hn3, htag, if_true, if_false, reduceIte] at h ⊢
    simp at h ⊢
    exact ⟨ihL hsub h.1, ihR hsub h.2⟩
  · intro t' p ro lv hn1 hn2 hn3 hn4 htag ihL ihR hsub h
    simp only [evalNode, hn1, hn2, hn3, hn4, htag, if_true, if_false, reduceIte] at h ⊢
    simp at h ⊢
    cases h with
    | inl hh => exact Or.inl (ihL hsub hh)
    | inr hh => exact Or.inr (ihR hsub hh)
  · intro t' p ro lv hn1 hn2 hn3 hn4 hn5 hsub h
    simp [evalNode, hn1, hn2, hn3, hn4, hn5] at h ⊢
