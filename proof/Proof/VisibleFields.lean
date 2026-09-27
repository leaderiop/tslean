/-!
# VisibleFields — INV-PILOT-011 (CCR-EL-060)

qadi's real Decision.ts `unionFields` — combining two policy nodes'
field-visibility restrictions. `VisibleFields = ReadonlyArray<string> |
undefined`: `undefined` means "all fields visible" (unrestricted). Getting
the `undefined` handling backwards — treating it as "no fields visible"
instead of "no restriction" — would silently over- or under-disclose fields
on a combined decision, the same class of defect INV-PILOT-002/003 guard for
Policy.ts's `fields`/`scope`.

`mem_dedupStrings` is re-proven here against THIS fixture's own generated
`dedupStrings` (same lemma SecurityLabel.lean already proves against its
own — each `check` unit is one fixture's generated model plus one proof
file, per that file's own precedent).

Since T-M0-07 (CCR-EL-111) the `.sort()` canonicalization sorts by
`utf16Le` — JS's UTF-16 code-unit order (EV-11), not Lean `String`'s
code-point `≤` — emitted module-locally next to `dedupStrings`; the
witnesses below evaluate through it explicitly.

A general symmetry theorem (`unionFields a b = unionFields b a` for ARBITRARY
`a`/`b`) was attempted and withdrawn: it needs a "sorted + same elements (as
a multiset) implies equal lists" lemma, which lives in Mathlib and has no
core-Lean equivalent to build from scratch without real extra infrastructure
work. `unionFields_mem` — the general MEMBERSHIP theorem, over arbitrary `a`
and `b` — is the load-bearing correctness property anyway (it says the union
actually contains the right fields, which is what the information-disclosure
concern is actually about); the commutativity gap is covered only by a
concrete witness below.
-/

open EL.VisibleFields

/-- `dedupStrings` preserves membership — the same contract SecurityLabel.lean
proves against its own copy of the same emitted helper. -/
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
        · rw [heq]; exact hx
        · exact htail
    · simp [ih]

/-- Either side unrestricted (`none`) means the union is unrestricted —
never silently narrowed to "no fields". -/
theorem unionFields_none_left (b : Option (List String)) : unionFields none b = none := by
  unfold unionFields
  simp

theorem unionFields_none_right (a : Option (List String)) : unionFields a none = none := by
  unfold unionFields
  cases a <;> simp

/-- INV-PILOT-011's load-bearing result: a field is visible under the union
of two restrictions iff it was visible under EITHER one, for ANY two
restriction lists — not just a fixed pair. -/
theorem unionFields_mem (a b : List String) (x : String) :
    x ∈ (unionFields (some a) (some b)).getD [] ↔ x ∈ a ∨ x ∈ b := by
  unfold unionFields
  simp [List.mem_mergeSort, mem_dedupStrings]

/-- A concrete witness: overlapping, differently-ordered inputs canonicalize
to one deduped, sorted list — `unionFields` actually computes, not just
rewrites symbolically. Since T-M0-07 (CCR-EL-111) the sort relation is
`utf16Le` (JS's UTF-16 code-unit order), so the simp set carries the utf16
definitions to evaluate the comparisons down to `decide`d Nat literals —
`List.mergeSort` is well-founded, so `rfl` cannot kernel-reduce it. -/
theorem unionFields_witness :
    unionFields (some ["b", "a"]) (some ["c", "a"]) = some ["a", "b", "c"] := by
  unfold unionFields
  simp [dedupStrings, List.mergeSort, utf16Le, utf16LeUnits, utf16UnitsOf, utf16Units]

/-- The general-symmetry gap's concrete instance: this particular pair
commutes (both orderings canonicalize to the same result), even though the
general theorem was withdrawn above. -/
theorem unionFields_comm_witness :
    unionFields (some ["b", "a"]) (some ["c", "a"]) = unionFields (some ["c", "a"]) (some ["b", "a"]) := by
  unfold unionFields
  simp [dedupStrings, List.mergeSort, utf16Le, utf16LeUnits, utf16UnitsOf, utf16Units]

#print axioms mem_dedupStrings
#print axioms unionFields_none_left
#print axioms unionFields_none_right
#print axioms unionFields_mem
#print axioms unionFields_witness
#print axioms unionFields_comm_witness
