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
