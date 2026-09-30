import TsLean
import TsLeanCorpus.Apps.VisibleFields

/-!
# VisibleFields — proofs over the GENERATED corpus (T-P2-11f, re-based by T-P2-29)

Theorems about the emitted `TsLeanCorpus.Apps.VisibleFields.unionFields`
(INV-PILOT-011; fixtures/apps/visible-fields.ts): combining two field-visibility
restrictions.  `undefined` means "all fields visible"; the union of two restrictions is
`[...new Set([...a, ...b])].sort()`.

## What is emitted (read first)

* `unionFields {ε} (a b : Option (List JsString)) : JsResult ε (Option (List JsString))`
  returns `none` if either side is `none` (unrestricted), else builds a `JsSet` of
  `JsKey.str` keys from `a ++ b` (the dedup, first occurrence wins) and sorts the values
  with the facade's comparator-less string sort `TsLean.Array.sortDefaultStr`
  (`Array.prototype.sort()` on `string[]`, EL-COMP-014 §7: UTF-16 code-unit order, EV-11).
  It never throws, so the fault type is free.
* Since T-P2-29 the sort is a DEFINITION, not an opaque external: every theorem below holds
  unconditionally.  The former hypothesis `SortSpec` ("the external returns a sorted
  permutation") is now the library's `sortDefaultStr_perm`/`sortDefaultStr_sorted`, and the
  order facts this file used to reprove (`lt_trans'`, `le_trans'`, `le_antisymm'`) are
  `JsString.lt_trans`/`le_trans`/`le_antisymm`.
* Array element `JsString`, not Lean `String`; the sort is by UTF-16 code units (EV-11).

## Divergences from the legacy theorems

* D1: the legacy `unionFields` was a total pure function computing a `mergeSort` over
  `utf16Le` on Lean `String`; the emitted one is a `JsResult` that always returns
  `pure (some r)` on two restrictions, and the statements say so.
* D2: the legacy general symmetry theorem was WITHDRAWN (needed "sorted + same multiset ⇒
  equal", not in core).  It is proved here (`unionFields_comm`) from
  `sortDefaultStr_perm_eq` (a sorted permutation under the total code-unit order is unique).
* D3: `mem_dedupStrings` was about the emitted helper `dedupStrings`; the current emission
  has no such helper (the dedup is `new Set(...)`), so it is restated over the emitted
  expression `dedupStrings xs := (JsSet.ofValues (xs.map .str)).values |>.filterMap …`.
-/

namespace TsLeanProofs.VisibleFields

open TsLean TsLeanCorpus.Apps.VisibleFields

/-! ## The dedup: `[...new Set([...a, ...b])]` on string keys -/

/-- The emitted set expression: `JsSet.ofValues` of the string keys, read back as strings
(exactly the argument the emitted code passes to the sort). -/
def dedupStrings (xs : List JsString) : List JsString :=
  List.filterMap (fun k => match k with | JsKey.str x => some x | _ => none)
    (JsSet.values (JsSet.ofValues (List.map JsKey.str xs)))

/-- First-occurrence dedup with an accumulator (the pure list that `ofValues` builds). -/
def dd : List JsString → List JsString → List JsString
  | acc, [] => acc
  | acc, k :: ks => if k ∈ acc then dd acc ks else dd (acc ++ [k]) ks

theorem str_svz (x k : JsString) : (JsKey.str x).sameValueZero (JsKey.str k) = decide (x = k) := by
  simp only [JsKey.sameValueZero]
  cases h : decide (x = k)
  · simp only [decide_eq_false_iff_not] at h
    simpa [beq_iff_eq] using fun e => h (by cases x; cases k; simp_all)
  · simp only [decide_eq_true_eq] at h
    subst h; simp

theorem add_str (ws : List JsString) (k : JsString) :
    (JsSet.add ⟨ws.map JsKey.str⟩ (JsKey.str k)) =
      if k ∈ ws then ⟨ws.map JsKey.str⟩ else ⟨(ws ++ [k]).map JsKey.str⟩ := by
  unfold JsSet.add JsSet.has
  simp only [List.any_map, Function.comp_def, str_svz]
  by_cases h : k ∈ ws
  · have : ws.any (fun x => decide (x = k)) = true := List.any_eq_true.2 ⟨k, h, by simp⟩
    simp [this, h]
  · have : ws.any (fun x => decide (x = k)) = false := by
      simp only [List.any_eq_false, decide_eq_true_eq]
      intro x hx e; exact h (e ▸ hx)
    simp [this, h]

theorem foldl_add (ks : List JsString) :
    ∀ acc : List JsString,
      List.foldl JsSet.add ⟨acc.map JsKey.str⟩ (ks.map JsKey.str) = ⟨(dd acc ks).map JsKey.str⟩ := by
  induction ks with
  | nil => intro acc; rfl
  | cons k ks ih =>
    intro acc
    simp only [List.map_cons, List.foldl_cons, add_str, dd]
    by_cases h : k ∈ acc
    · simp [h, ih]
    · simp only [h, ite_false]
      rw [ih]

theorem dd_nodup (ks : List JsString) : ∀ acc : List JsString, acc.Nodup → (dd acc ks).Nodup := by
  induction ks with
  | nil => intro acc h; exact h
  | cons k ks ih =>
    intro acc h
    simp only [dd]
    by_cases hk : k ∈ acc
    · simp only [hk, ite_true]; exact ih acc h
    · simp only [hk, ite_false]
      apply ih
      simp only [List.nodup_append, h, List.nodup_cons, List.not_mem_nil, not_false_eq_true,
        List.nodup_nil, and_self, true_and]
      intro a ha b hb e
      simp only [List.mem_singleton] at hb
      subst hb; subst e; exact hk ha

theorem mem_dd (ks : List JsString) : ∀ (acc : List JsString) (y : JsString),
    y ∈ dd acc ks ↔ y ∈ acc ∨ y ∈ ks := by
  induction ks with
  | nil => intro acc y; simp [dd]
  | cons k ks ih =>
    intro acc y
    simp only [dd]
    by_cases hk : k ∈ acc
    · simp only [hk, ite_true, ih, List.mem_cons]
      constructor
      · rintro (h | h)
        · exact Or.inl h
        · exact Or.inr (Or.inr h)
      · rintro (h | h | h)
        · exact Or.inl h
        · exact Or.inl (h ▸ hk)
        · exact Or.inr h
    · simp [hk, ih, or_assoc]

/-- The emitted set expression is the first-occurrence dedup. -/
theorem dedupStrings_eq (xs : List JsString) : dedupStrings xs = dd [] xs := by
  unfold dedupStrings JsSet.ofValues
  have := foldl_add xs []
  have e : JsSet.empty = (⟨[].map JsKey.str⟩ : JsSet) := rfl
  rw [e, this]
  simp [JsSet.values, List.filterMap_map, Function.comp_def]

/-- Legacy `mem_dedupStrings`: the dedup preserves membership. -/
theorem mem_dedupStrings (xs : List JsString) (y : JsString) : y ∈ dedupStrings xs ↔ y ∈ xs := by
  rw [dedupStrings_eq, mem_dd]; simp

/-- The dedup has no duplicates (a JS `Set` property). -/
theorem dedupStrings_nodup (xs : List JsString) : (dedupStrings xs).Nodup := by
  rw [dedupStrings_eq]; exact dd_nodup xs [] List.nodup_nil

/-! ## `unionFields` -/

/-- Either side unrestricted (`none`) means the union is unrestricted: never silently
narrowed to "no fields". -/
theorem unionFields_none_left {ε : Type} (b : Option (List JsString)) :
    (unionFields none b : JsResult ε _) = pure none := by
  simp [unionFields]

theorem unionFields_none_right {ε : Type} (a : Option (List JsString)) :
    (unionFields a none : JsResult ε _) = pure none := by
  cases a <;> simp [unionFields]

/-- `unionFields` of two restrictions is the JS string sort of the deduplicated
concatenation (never faults). -/
theorem unionFields_some {ε : Type} (a b : List JsString) :
    (unionFields (some a) (some b) : JsResult ε _) =
      pure (some (Array.sortDefaultStr (dedupStrings (a ++ b)))) := by
  simp only [unionFields, Option.isNone_some, Bool.or_self, Bool.false_eq_true, ↓reduceIte,
    Option.getDM, pure_bind]
  rfl

/-- INV-PILOT-011's load-bearing result: a field is visible under the union of two
restrictions iff it was visible under EITHER one, for ANY two restriction lists. -/
theorem unionFields_mem {ε : Type} (a b : List JsString) (x : JsString) :
    ∃ r : List JsString, (unionFields (some a) (some b) : JsResult ε _) = pure (some r) ∧
      (x ∈ r ↔ x ∈ a ∨ x ∈ b) := by
  refine ⟨_, unionFields_some a b, ?_⟩
  rw [Array.mem_sortDefaultStr, mem_dedupStrings]; simp

/-- The union has no duplicated field. -/
theorem unionFields_nodup {ε : Type} (a b : List JsString) :
    ∃ r : List JsString, (unionFields (some a) (some b) : JsResult ε _) = pure (some r) ∧
      r.Nodup :=
  ⟨_, unionFields_some a b,
    (Array.sortDefaultStr_perm _).nodup_iff.2 (dedupStrings_nodup _)⟩

/-- The union is sorted in JS code-unit order. -/
theorem unionFields_sorted {ε : Type} (a b : List JsString) :
    ∃ r : List JsString, (unionFields (some a) (some b) : JsResult ε _) = pure (some r) ∧
      r.Pairwise (fun x y => x.le y = true) :=
  ⟨_, unionFields_some a b, Array.sortDefaultStr_sorted _⟩

/-- GENERAL symmetry (withdrawn in the legacy port for lack of a sorted-perm-equal lemma):
`unionFields a b = unionFields b a` for ARBITRARY restrictions. -/
theorem unionFields_comm {ε : Type} (a b : Option (List JsString)) :
    (unionFields a b : JsResult ε _) = unionFields b a := by
  cases a with
  | none => rw [unionFields_none_left, unionFields_none_right]
  | some a =>
    cases b with
    | none => rw [unionFields_none_left, unionFields_none_right]
    | some b =>
      rw [unionFields_some, unionFields_some]
      have hperm : (dedupStrings (a ++ b)).Perm (dedupStrings (b ++ a)) := by
        rw [List.perm_ext_iff_of_nodup (dedupStrings_nodup _) (dedupStrings_nodup _)]
        intro y
        rw [mem_dedupStrings, mem_dedupStrings]
        simp [or_comm]
      rw [Array.sortDefaultStr_perm_eq hperm]

/-- A concrete witness (legacy `unionFields_witness`): overlapping, differently-ordered
inputs canonicalize to one deduped, sorted list. -/
theorem unionFields_witness {ε : Type} :
    (unionFields (some [JsString.ofUtf16 "b", JsString.ofUtf16 "a"])
        (some [JsString.ofUtf16 "c", JsString.ofUtf16 "a"]) : JsResult ε _) =
      pure (some [JsString.ofUtf16 "a", JsString.ofUtf16 "b", JsString.ofUtf16 "c"]) := by
  rw [unionFields_some]
  have hd : dedupStrings ([JsString.ofUtf16 "b", JsString.ofUtf16 "a"] ++
      [JsString.ofUtf16 "c", JsString.ofUtf16 "a"]) =
      [JsString.ofUtf16 "b", JsString.ofUtf16 "a", JsString.ofUtf16 "c"] := by
    rw [dedupStrings_eq]
    decide
  rw [hd, Array.sortDefaultStr_eq_of_perm_sorted
    (ys := [JsString.ofUtf16 "a", JsString.ofUtf16 "b", JsString.ofUtf16 "c"]) (by decide) (by decide)]

/-- The legacy commutativity witness, now an instance of the general theorem. -/
theorem unionFields_comm_witness {ε : Type} :
    (unionFields (some [JsString.ofUtf16 "b", JsString.ofUtf16 "a"])
        (some [JsString.ofUtf16 "c", JsString.ofUtf16 "a"]) : JsResult ε _) =
      unionFields (some [JsString.ofUtf16 "c", JsString.ofUtf16 "a"])
        (some [JsString.ofUtf16 "b", JsString.ofUtf16 "a"]) :=
  unionFields_comm _ _

/-- EV-11 witness: the order is the UTF-16 code-unit order, not the code-point order.
`"😀"` (U+1F600, units D83D DE00) sorts BEFORE `"\uFF5E"` (unit FF5E) in JS although its
code point is larger; the legacy `String`-order model would put them the other way. -/
theorem unionFields_utf16_order {ε : Type} :
    (unionFields (some [JsString.ofUtf16 "\uFF5E"]) (some [JsString.ofUtf16 "😀"]) :
        JsResult ε _) =
      pure (some [JsString.ofUtf16 "😀", JsString.ofUtf16 "\uFF5E"]) := by
  rw [unionFields_some]
  have hd : dedupStrings ([JsString.ofUtf16 "\uFF5E"] ++ [JsString.ofUtf16 "😀"]) =
      [JsString.ofUtf16 "\uFF5E", JsString.ofUtf16 "😀"] := by
    rw [dedupStrings_eq]
    decide
  rw [hd, Array.sortDefaultStr_eq_of_perm_sorted
    (ys := [JsString.ofUtf16 "😀", JsString.ofUtf16 "\uFF5E"]) (List.Perm.swap _ _ _) (by decide)]

/-- The two strings of the previous witness really are ordered against the code-point
order: `"😀" < "\uFF5E"` in JS (`JsString.lt`), while their code points compare the other
way. -/
theorem astral_before_bmp_high :
    (JsString.ofUtf16 "😀").lt (JsString.ofUtf16 "\uFF5E") = true ∧
      ('\uFF5E'.toNat < '😀'.toNat) := by
  refine ⟨by decide, by decide⟩

end TsLeanProofs.VisibleFields
