/-!
# FieldPathShape — INV-PILOT-005 (CCR-EL-048 follow-through, SUB-R-141..143)

A third real qadi module: `FieldPath.ts`'s spec-shape containment order —
the machinery `Decision.ts`'s `intersectFields` uses to decide which of two
field-visibility specs is the more restrictive one.

The source's own doc comment is explicit that `Incomparable` is the only
*safe* answer whenever the general relationship isn't provably determined
by path structure alone: "claiming a static answer there would have been a
genuine defect, not a conservative approximation of one." That framing only
holds together if `compareShapes` doesn't quietly depend on argument order
— a caller checking `compareShapes(a, b)` and one checking
`compareShapes(b, a)` must always get consistent answers. This proves that:
swapping the two operands always swaps `"ALessB"`/`"BLessA"` and leaves
`"Equal"`/`"Incomparable"` alone, for every possible pair of shapes — not
just the ones a test happened to construct.
-/

open EL.FieldPathShape

/-- Proof-side only (not extracted — `Containment`'s four values have no
qadi-defined "swap" of their own): the symmetry statement's own vocabulary
for "what compareShapes should say when its operands are swapped." -/
def swapContainment (c : String) : String :=
  if c = "ALessB" then "BLessA" else if c = "BLessA" then "ALessB" else c

/-- Every shape is exactly as broad as itself. -/
theorem compareShapes_refl (a : SpecShape) : compareShapes a a = "Equal" := by
  unfold compareShapes samePath
  simp

theorem samePath_symm (p q : List String) : samePath p q = samePath q p := by
  unfold samePath
  simp [eq_comm]

/-- Two paths can't each be a strict prefix of the other. -/
theorem isStrictPrefix_not_both (p q : List String) :
    isStrictPrefix p q = true → isStrictPrefix q p = false := by
  unfold isStrictPrefix
  intro h
  have hlen : p.length < q.length := by
    have := h
    simp only [Bool.and_eq_true, decide_eq_true_eq] at this
    exact this.1
  apply Bool.eq_false_iff.mpr
  intro hcon
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hcon
  omega

theorem reachLt_asymm (a b : Option Nat) (h : a ≠ b) :
    reachLt a b = !reachLt b a := by
  unfold reachLt
  match a, b with
  | none, none => exact absurd rfl h
  | none, some y => rfl
  | some x, none => rfl
  | some x, some y =>
    have hxy : x ≠ y := fun heq => h (by rw [heq])
    rcases Nat.lt_trichotomy x y with hlt | heq | hgt
    · have hnotyx : ¬ y < x := by omega
      simp [hlt, hnotyx]
    · exact absurd heq hxy
    · have hnotxy : ¬ x < y := by omega
      simp [hgt, hnotxy]

/-- INV-PILOT-005 — `compareShapes` is well-defined regardless of argument
order: swapping the operands always swaps `"ALessB"`/`"BLessA"` and leaves
`"Equal"`/`"Incomparable"` fixed, for every possible pair of shapes. -/
theorem compareShapes_symm (a b : SpecShape) :
    compareShapes b a = swapContainment (compareShapes a b) := by
  unfold compareShapes swapContainment
  rw [show samePath b.path a.path = samePath a.path b.path from (samePath_symm b.path a.path).trans (by rw [samePath_symm])]
  by_cases hsame : samePath a.path b.path = true
  · simp only [hsame, if_true]
    by_cases hreach : a.reach = b.reach
    · simp [hreach]
    · have hreach2 : b.reach ≠ a.reach := fun h => hreach h.symm
      simp only [hreach, hreach2, if_false]
      rw [reachLt_asymm b.reach a.reach hreach2]
      rcases hlt : reachLt a.reach b.reach <;> simp
  · simp only [hsame, Bool.false_eq_true, if_false, Bool.not_eq_true] at *
    by_cases hab : isStrictPrefix a.path b.path = true
    · have hba : isStrictPrefix b.path a.path = false := isStrictPrefix_not_both _ _ hab
      simp only [hab, hba, if_true, Bool.false_eq_true, if_false]
      by_cases hnone : a.reach = none <;> simp [hnone]
    · by_cases hba : isStrictPrefix b.path a.path = true
      · have hab' : isStrictPrefix a.path b.path = false := isStrictPrefix_not_both _ _ hba
        simp only [hab', hba, if_true, Bool.false_eq_true, if_false]
        by_cases hnone : b.reach = none <;> simp [hnone]
      · simp only [Bool.not_eq_true] at hab hba
        simp [hab, hba]

#print axioms compareShapes_refl
#print axioms samePath_symm
#print axioms isStrictPrefix_not_both
#print axioms reachLt_asymm
#print axioms compareShapes_symm
