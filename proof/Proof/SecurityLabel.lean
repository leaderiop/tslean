/-!
# SecurityLabel — INV-PILOT-004 (CCR-EL-048 follow-through, SUB-R-134..138)

A different qadi module than the Policy.ts family: the security-label
dominance lattice (`compareLabels`/`labelDominates`/`join`/`meet`) that
backs Bell–LaPadula-style access decisions.

Real qadi's own doc comment on `join` names an exact, documented defect
class (ADR-QD-029): "the natural mistake is to take the higher level and
carry ITS compartments, which yields a label the correct one dominates —
so the result under-classifies... a reader without the BIO clearance reads
BIO material while every comparison in the system behaves correctly." This
proves `join`'s actual implementation does not have that defect: the join
of any two labels dominates both of them, for every possible label — not
just the ones a differential test grid happened to exercise.
-/

open EL.SecurityLabel

/-- `new Set(xs)` preserves membership (the property both `covers`'s `.has`
check and `join`/`meet`'s dedup actually depend on — the dialect's `setNew`
lowering must be a real dedup, not a silent identity, and this is the
membership contract that makes it usable for proof). -/
theorem mem_dedupStrings (xs : List String) (y : String) : y ∈ dedupStrings xs ↔ y ∈ xs := by
  induction xs with
  | nil => simp [dedupStrings]
  | cons x xs ih =>
    simp only [dedupStrings]
    split
    · rename_i hx
      rw [ih]
      constructor
      · intro h; exact List.mem_cons_of_mem x h
      · intro h
        rcases List.mem_cons.mp h with heq | htail
        · exact heq ▸ hx
        · exact htail
    · rename_i hx
      rw [List.mem_cons, List.mem_cons, ih]

/-- `covers wider narrower` is true whenever every element of `narrower` is
already in `wider` — the general fact both `join`-dominance proofs below
instantiate (once with `wider = join a b`'s compartments and `narrower =
a.compartments`, once with `b.compartments`). -/
theorem covers_of_subset (wider narrower : List String) (h : ∀ y, y ∈ narrower → y ∈ wider) :
    covers wider narrower = true := by
  unfold covers
  split
  · rfl
  · simp only [List.all_eq_true]
    intro c hc
    rw [List.contains_eq_mem, decide_eq_true_eq, mem_dedupStrings]
    exact h c hc

/-- Whenever `a` is at least as high and at least as broad as `b`,
`labelDominates a b` is true — the only two `compareLabels` branches
("Equal", "Dominates") that satisfy it. -/
theorem labelDominates_of_dominates (a b : SecurityLabel)
    (hlvl : a.level >= b.level) (hcov : covers a.compartments b.compartments = true) :
    labelDominates a b = true := by
  have key : compareLabels a b = "Equal" ∨ compareLabels a b = "Dominates" := by
    unfold compareLabels
    by_cases hb : b.level >= a.level ∧ covers b.compartments a.compartments = true
    · simp [hlvl, hcov, hb]
    · simp [hlvl, hcov, hb]
  unfold labelDominates
  rcases key with h | h <;> simp [h]

/-- INV-PILOT-004 — the join of any two labels dominates the left operand,
for every possible label. This is the ADR-QD-029 under-classification
defect stated as its negation: `join`'s level is the max of both
(`hlvl`, by `omega`), and its compartments are the deduped union, so every
compartment `a` requires is present (`hcov`, via `mem_dedupStrings` +
`List.mem_append_left`) — never dropped in favour of "the higher side's own
compartments", which is exactly the mistake the source comment warns
against. -/
theorem join_dominates_left (a b : SecurityLabel) : labelDominates (join a b) a = true := by
  apply labelDominates_of_dominates
  · unfold join; simp; omega
  · unfold join
    exact covers_of_subset _ _ (fun y hy => (mem_dedupStrings _ y).mpr (List.mem_append_left _ hy))

/-- INV-PILOT-004, the dual: the join of any two labels dominates the right
operand too — `join` is symmetric in what it protects, not just in name. -/
theorem join_dominates_right (a b : SecurityLabel) : labelDominates (join a b) b = true := by
  apply labelDominates_of_dominates
  · unfold join; simp; omega
  · unfold join
    exact covers_of_subset _ _ (fun y hy => (mem_dedupStrings _ y).mpr (List.mem_append_right _ hy))

/-- `labelDominates` is reflexive — real qadi's own doc comment claims this
("a label dominates itself, so reading and writing at your own level are
both permitted, which is what Bell–LaPadula requires"); this is that claim,
proved for every possible label rather than asserted in a comment. -/
theorem labelDominates_refl (a : SecurityLabel) : labelDominates a a = true := by
  apply labelDominates_of_dominates
  · omega
  · exact covers_of_subset _ _ (fun y hy => hy)

#print axioms mem_dedupStrings
#print axioms covers_of_subset
#print axioms join_dominates_left
#print axioms join_dominates_right
#print axioms labelDominates_refl
