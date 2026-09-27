/-!
# EffectLean.Core — shared list-measure lemmas (DP-M05 v0, EL-COMP-003)

Polymorphic counting/counting-adjacent facts over `List` with **Bool**
predicates — the form the generated models use (`List.find? (fun a => decide …)`).
Corpus proof files build on these instead of re-proving them (the
`--prelude` check mechanism concatenates this module ahead of the proof).

Mathlib-style conventions: snake_case, docstrings, `sorry`-free (the
`#print axioms` audit at the bottom is the evidence, gate-enforced).
-/

namespace EffectLean

/-- Number of entries of `l` satisfying the Bool predicate `p`. -/
def countPred (l : List α) (p : α → Bool) : Nat :=
  match l with
  | [] => 0
  | a :: rest => (if p a then 1 else 0) + countPred rest p

/-- Appending one entry grows the count by exactly the entry's own membership. -/
theorem countPred_append_single (l : List α) (a : α) (p : α → Bool) :
    countPred (l ++ [a]) p = countPred l p + (if p a then 1 else 0) := by
  induction l with
  | nil => simp [countPred]
  | cons x xs ih =>
    simp only [List.cons_append, countPred, ih]
    by_cases hp : p x
    · simp [hp]
      omega
    · simp [hp]

/-- `find?` returning `none` means the predicate matches nothing. -/
theorem countPred_eq_zero_of_findEq_none (l : List α) (p : α → Bool)
    (h : l.find? p = none) :
    countPred l p = 0 := by
  induction l with
  | nil => rfl
  | cons a as ih =>
    rw [List.find?_cons] at h
    by_cases hp : p a
    · simp [hp] at h
    · have h2 : as.find? p = none := by simpa [hp] using h
      simp [countPred, hp, ih h2]

/-- A positive count means `find?` finds an entry. -/
theorem findEq_some_of_countPred_pos (l : List α) (p : α → Bool)
    (h : 0 < countPred l p) :
    ∃ x, l.find? p = some x := by
  induction l with
  | nil => simp [countPred] at h
  | cons a as ih =>
    by_cases hp : p a
    · exact ⟨a, by simp [hp]⟩
    · simp [countPred, hp] at h
      obtain ⟨x, hx⟩ := ih h
      exact ⟨x, by simp [hp, hx]⟩

/-- A zero count means the predicate matches nothing — the converse of
`countPred_eq_zero_of_findEq_none`. -/
theorem find_eq_none_of_countPred_zero (l : List α) (p : α → Bool)
    (h : countPred l p = 0) :
    l.find? p = none := by
  induction l with
  | nil => rfl
  | cons a as ih =>
    simp only [countPred] at h
    by_cases hp : p a
    · simp [hp] at h
    · simp [countPred, hp] at h
      simp [countPred, hp, ih h]

/-- `find?` and `map` commute with respect to counts when the map preserves
the predicate — stated for name-shaped records via the mapped predicate. -/
theorem countPred_map (l : List α) (p : α → Bool) (f : α → β) (q : β → Bool)
    (h : ∀ a, p a = q (f a)) :
    countPred (l.map f) q = countPred l p := by
  induction l with
  | nil => simp [countPred]
  | cons a as ih =>
    simp only [List.map_cons, countPred]
    by_cases hp : p a
    · rw [← h a]
      simp [hp, ih]
    · rw [← h a]
      simp [hp, ih]

/-- `find?` returning `none` means the predicate matches nothing — stated
directly on the predicate (no counting detour). -/
theorem forall_false_of_findEq_none (l : List α) (p : α → Bool)
    (h : l.find? p = none) :
    ∀ a, a ∈ l → p a = false :=
  fun a ha => by simpa using List.find?_eq_none.mp h a ha

/-- A predicate false on every element makes `find?` return `none` — the
converse of `forall_false_of_findEq_none`. -/
theorem findEq_none_of_forall_false (l : List α) (p : α → Bool)
    (h : ∀ a, a ∈ l → p a = false) :
    l.find? p = none :=
  List.find?_eq_none.mpr (fun a ha => by simpa using h a ha)

/-- UTF-16 code units of one character (T-M0-07, CCR-EL-111): a BMP code
point is its own single unit; an astral point (≥ 0x10000) is the surrogate
pair `0xD800 + ((v - 0x10000) >>> 10)`, `0xDC00 + ((v - 0x10000) &&& 0x3FF)`
— JS's own encoding (ECMA-262 §10.1.1's UTF16Encoding). A Lean `String`
cannot hold lone surrogates, so this is exact for well-formed strings only;
full fidelity is `JsString`'s (EL-COMP-012). -/
def utf16Units (c : Char) : List Nat :=
  let v := c.toNat
  if v < 0x10000 then [v]
  else [0xD800 + ((v - 0x10000) >>> 10), 0xDC00 + ((v - 0x10000) &&& 0x3FF)]

/-- UTF-16 code-unit sequence of a string — JS's comparison datum. -/
def utf16UnitsOf (s : String) : List Nat := s.toList.flatMap utf16Units

/-- Lexicographic `≤` on code-unit lists — JS's default string comparison
(ECMA-262 §22.1.3.29 CompareAbstractRelation on code units), NOT Lean
`String`'s code-point order: `utf16Le "😀" "！" = true` (0xD83D < 0xFF01)
while `"😀" ≤ "！"` is false in Lean. -/
def utf16LeUnits : List Nat → List Nat → Bool
  | [], _ => true
  | _, [] => false
  | x :: xs, y :: ys => if x < y then true else if y < x then false else utf16LeUnits xs ys

/-- The sort relation the emitter's `sortStrings` lowering uses. Mirrored
module-locally by every generated module that emits `utf16Le` (review B8:
`cli check` concatenates generated + prelude + proof, and legs without
`--prelude` never see this file) — keep the two copies textually identical. -/
def utf16Le (a b : String) : Bool := utf16LeUnits (utf16UnitsOf a) (utf16UnitsOf b)

-- The model-side guard table, row-aligned with PAIRS in
-- tests/differential/sort-utf16.differential.test.ts (both directions of
-- every pair; that file also covers the unprintable U+E000 row via a JS
-- escape, which a Lean string literal cannot carry).
#guard utf16Le "a" "b" = true
#guard utf16Le "b" "a" = false
#guard utf16Le "" "a" = true
#guard utf16Le "ab" "b" = true
#guard utf16Le "z" "é" = true
#guard utf16Le "é" "z" = false
#guard utf16Le "😀" "！" = true
#guard utf16Le "！" "😀" = false



#print axioms countPred_append_single
#print axioms forall_false_of_findEq_none
#print axioms findEq_none_of_forall_false
#print axioms countPred_eq_zero_of_findEq_none
#print axioms findEq_some_of_countPred_pos
#print axioms countPred_map
#print axioms find_eq_none_of_countPred_zero

end EffectLean
