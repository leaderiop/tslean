import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.VisibleFields

/-!
# VisibleFields — proofs over the GENERATED corpus (T-P2-11f)

Theorems about the emitted `TsLeanCorpus.Apps.VisibleFields.unionFields`
(INV-PILOT-011; fixtures/apps/visible-fields.ts): combining two field-visibility
restrictions.  `undefined` means "all fields visible"; the union of two restrictions is
`[...new Set([...a, ...b])].sort()`.

## What is emitted (read first)

* `unionFields (a b : Option (List JsString)) : JsResult TslValue (Option (List JsString))`
  returns `none` if either side is `none` (unrestricted), else builds a `JsSet` of
  `JsKey.str` keys from `a ++ b` (the dedup, first occurrence wins) and hands the values to
  the **opaque external** `ext_es_Array_prototype_sort_c2bfd8c6` (`Array.prototype.sort`
  with no comparator on `string[]`).  The fault type is fixed to `TslValue` by the external.
* `ext_es_Array_prototype_sort_c2bfd8c6` is `opaque`: NO theorem can say anything about its
  result except through a hypothesis.  That hypothesis is the single named `SortSpec` below:
  "for every list, the external returns a permutation of it that is sorted by the JS string
  order (`JsString.le`, the UTF-16 code-unit order of ECMA-262 §22.1.3.10)".  It is exactly
  what JS `sort()` does on a string array (ECMA-262 §23.1.3.29 SortCompare on strings) and is
  **satisfiable**: `sortSpec_model` proves that the pure model `mergeSort` by `JsString.le`
  meets it for every list (this needs transitivity/totality of the code-unit order, proved
  here as `lt_trans'`/`le_trans'`; the library exposes only irreflexivity/asymmetry/totality).
  Only the theorems that mention the sorted output take `SortSpec`; the `none` cases and the
  set-construction lemmas use no hypothesis at all.
* The facade has `TsLean.Array.sort` with a comparator (and `sortDefault` for numbers), but
  no comparator-less STRING `sort`, so this external remains (follow-up filed in the report).
* Array element `JsString`, not Lean `String`; the sort is by UTF-16 code units (EV-11).

## Divergences from the legacy theorems

* D1: the legacy `unionFields` was a total pure function computing a `mergeSort` over
  `utf16Le` on Lean `String`; the emitted one is a `JsResult` over an opaque sort.  Every
  statement about the sorted output now carries `SortSpec` (a hypothesis about a library
  operation, made explicit), and gives `unionFields … = pure (some r)` with the property of
  `r`.
* D2: the legacy general symmetry theorem was WITHDRAWN (needed "sorted + same multiset ⇒
  equal", not in core).  It is proved here (`unionFields_comm`), under `SortSpec`, by
  `List.Perm.eq_of_pairwise` (antisymmetry of the total order on distinct strings) — the
  legacy note's claimed obstruction disappears once the order facts are available.
* D3: `mem_dedupStrings` was about the emitted helper `dedupStrings`; the current emission
  has no such helper (the dedup is `new Set(...)`), so it is restated over the emitted
  expression `dedupStrings xs := (JsSet.ofValues (xs.map .str)).values |>.filterMap …`.
-/

namespace TsLeanProofs.VisibleFields

open TsLean TsLeanCorpus.Apps.VisibleFields

/-! ## The code-unit order is a total order (transitivity, not exported by the library) -/

/-- The lexicographic order on unit lists that `JsString.lt` computes. -/
def lex : List UInt16 → List UInt16 → Bool
  | [], [] => false
  | [], _ :: _ => true
  | _ :: _, [] => false
  | x :: xs, y :: ys => if x = y then lex xs ys else decide (x < y)

/-- A `JsString` from a unit list. -/
def mkS (xs : List UInt16) : JsString := ⟨xs.toArray⟩

/-- `JsString.lt` on unit lists is `lex` (definitional unfolding of the library order). -/
theorem lt_mk : ∀ xs ys, (mkS xs).lt (mkS ys) = lex xs ys
  | [], [] => rfl
  | [], _ :: _ => rfl
  | _ :: _, [] => rfl
  | x :: xs, y :: ys => by
    show (if x = y then (mkS xs).lt (mkS ys) else decide (x < y)) = _
    rw [lt_mk xs ys]; rfl

theorem lex_trans : ∀ xs ys zs : List UInt16, lex xs ys = true → lex ys zs = true → lex xs zs = true
  | [], _, [], _, h2 => by
    cases ‹List UInt16› <;> simp [lex] at h2
  | [], _, _ :: _, _, _ => rfl
  | _ :: _, [], _, h1, _ => by simp [lex] at h1
  | _ :: _, _ :: _, [], _, h2 => by simp [lex] at h2
  | x :: xs, y :: ys, z :: zs, h1, h2 => by
    simp only [lex] at h1 h2 ⊢
    by_cases hxy : x = y
    · subst hxy
      by_cases hxz : x = z
      · subst hxz
        simp only [ite_true] at h1 h2 ⊢
        exact lex_trans xs ys zs h1 h2
      · simp only [ite_true] at h1
        simp only [hxz, ite_false] at h2 ⊢
        exact h2
    · by_cases hyz : y = z
      · subst hyz
        simp only [hxy, ite_false] at h1
        simp only [ite_true] at h2
        simp only [hxy, ite_false]
        exact h1
      · simp only [hxy, hyz, ite_false, decide_eq_true_eq] at h1 h2
        have hxz : x ≠ z := by
          intro h; subst h
          exact absurd (Nat.lt_trans h1 h2) (Nat.lt_irrefl _)
        simp only [hxz, ite_false, decide_eq_true_eq]
        exact Nat.lt_trans h1 h2

theorem lt_trans' (a b c : JsString) (h1 : a.lt b = true) (h2 : b.lt c = true) : a.lt c = true := by
  obtain ⟨a⟩ := a; obtain ⟨b⟩ := b; obtain ⟨c⟩ := c
  have e : ∀ u : Array UInt16, (⟨u⟩ : JsString) = mkS u.toList := fun u => by simp [mkS]
  rw [e a, e b, e c] at *
  rw [lt_mk] at *
  exact lex_trans _ _ _ h1 h2

/-- `≤` is transitive. -/
theorem le_trans' (a b c : JsString) (h1 : a.le b = true) (h2 : b.le c = true) : a.le c = true := by
  simp only [JsString.le, Bool.not_eq_true'] at h1 h2 ⊢
  cases hca : c.lt a
  · rfl
  · exfalso
    rcases JsString.lt_total b c with h | h | h
    · have := lt_trans' b c a h hca
      rw [h1] at this; exact Bool.noConfusion this
    · subst h; rw [h1] at hca; exact Bool.noConfusion hca
    · rw [h2] at h; exact Bool.noConfusion h

/-- `≤` is antisymmetric (on distinct strings the order is strict). -/
theorem le_antisymm' (a b : JsString) (h1 : a.le b = true) (h2 : b.le a = true) : a = b := by
  rcases (JsString.le_iff_lt_or_eq a b).1 h1 with h | h
  · rcases (JsString.le_iff_lt_or_eq b a).1 h2 with h' | h'
    · simp [JsString.lt_asym a b h] at h'
    · exact h'.symm
  · exact h

/-! ## The one hypothesis: what JS `Array.prototype.sort()` does on a string array -/

/-- `ext_es_Array_prototype_sort_c2bfd8c6` is the reference JS string sort: for every
list it returns (never faults) a permutation of the input sorted by the UTF-16
code-unit order (`JsString.le`).  On distinct elements the result is unique. -/
def SortSpec : Prop :=
  ∀ xs : List JsString, ∃ ys : List JsString,
    (TsLeanCorpus.External.ext_es_Array_prototype_sort_c2bfd8c6 xs :
        JsResult TslValue (List JsString)) = pure ys ∧
      ys.Perm xs ∧ ys.Pairwise (fun a b => a.le b = true)

/-- Satisfiability of `SortSpec`: the pure model "merge sort by `JsString.le`" meets the
specification for every list (so the hypothesis is consistent; any interpretation of the
opaque constant as this function validates every theorem below). -/
theorem sortSpec_model {ε : Type} (xs : List JsString) :
    ∃ ys : List JsString,
      (pure (xs.mergeSort (fun a b => a.le b)) : JsResult ε (List JsString)) = pure ys ∧
      ys.Perm xs ∧ ys.Pairwise (fun a b => a.le b = true) :=
  ⟨_, rfl, List.mergeSort_perm xs _,
    List.pairwise_mergeSort le_trans'
      (fun a b => by simpa using JsString.le_total a b) xs⟩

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
narrowed to "no fields".  (No hypothesis: the early return precedes the external.) -/
theorem unionFields_none_left (b : Option (List JsString)) :
    unionFields none b = pure none := by
  simp [unionFields]

theorem unionFields_none_right (a : Option (List JsString)) :
    unionFields a none = pure none := by
  cases a <;> simp [unionFields]

/-- `unionFields` of two restrictions, under `SortSpec`, returns a sorted permutation of
the deduplicated concatenation (never faults). -/
theorem unionFields_some (hs : SortSpec) (a b : List JsString) :
    ∃ ys : List JsString, unionFields (some a) (some b) = pure (some ys) ∧
      ys.Perm (dedupStrings (a ++ b)) ∧ ys.Pairwise (fun x y => x.le y = true) := by
  obtain ⟨ys, hy, hp, hsort⟩ := hs (dedupStrings (a ++ b))
  refine ⟨ys, ?_, hp, hsort⟩
  simp only [unionFields, Option.isNone_some, Bool.or_self, Bool.false_eq_true, ↓reduceIte,
    Option.getDM, pure_bind]
  show (do let r ← TsLeanCorpus.External.ext_es_Array_prototype_sort_c2bfd8c6 (dedupStrings (a ++ b))
           pure (some r) : JsResult TslValue _) = _
  rw [hy]; rfl

/-- INV-PILOT-011's load-bearing result: a field is visible under the union of two
restrictions iff it was visible under EITHER one, for ANY two restriction lists. -/
theorem unionFields_mem (hs : SortSpec) (a b : List JsString) (x : JsString) :
    ∃ r : List JsString, unionFields (some a) (some b) = pure (some r) ∧
      (x ∈ r ↔ x ∈ a ∨ x ∈ b) := by
  obtain ⟨ys, h, hp, _⟩ := unionFields_some hs a b
  refine ⟨ys, h, ?_⟩
  rw [hp.mem_iff, mem_dedupStrings]; simp

/-- The union has no duplicated field. -/
theorem unionFields_nodup (hs : SortSpec) (a b : List JsString) :
    ∃ r : List JsString, unionFields (some a) (some b) = pure (some r) ∧ r.Nodup := by
  obtain ⟨ys, h, hp, _⟩ := unionFields_some hs a b
  exact ⟨ys, h, hp.nodup_iff.2 (dedupStrings_nodup _)⟩

/-- The union is sorted in JS code-unit order. -/
theorem unionFields_sorted (hs : SortSpec) (a b : List JsString) :
    ∃ r : List JsString, unionFields (some a) (some b) = pure (some r) ∧
      r.Pairwise (fun x y => x.le y = true) := by
  obtain ⟨ys, h, _, hsort⟩ := unionFields_some hs a b
  exact ⟨ys, h, hsort⟩

/-- GENERAL symmetry (withdrawn in the legacy port for lack of a sorted-perm-equal lemma):
`unionFields a b = unionFields b a` for ARBITRARY restrictions, under `SortSpec`. -/
theorem unionFields_comm (hs : SortSpec) (a b : Option (List JsString)) :
    unionFields a b = unionFields b a := by
  cases a with
  | none => rw [unionFields_none_left, unionFields_none_right]
  | some a =>
    cases b with
    | none => rw [unionFields_none_left, unionFields_none_right]
    | some b =>
      obtain ⟨r1, h1, p1, s1⟩ := unionFields_some hs a b
      obtain ⟨r2, h2, p2, s2⟩ := unionFields_some hs b a
      rw [h1, h2]
      have hperm : r1.Perm r2 := by
        have n1 : r1.Nodup := p1.nodup_iff.2 (dedupStrings_nodup _)
        have n2 : r2.Nodup := p2.nodup_iff.2 (dedupStrings_nodup _)
        rw [List.perm_ext_iff_of_nodup n1 n2]
        intro y
        rw [p1.mem_iff, p2.mem_iff, mem_dedupStrings, mem_dedupStrings]
        simp [or_comm]
      have := List.Perm.eq_of_pairwise (fun x y _ _ h h' => le_antisymm' x y h h') s1 s2 hperm
      rw [this]

/-- A concrete witness (legacy `unionFields_witness`): overlapping, differently-ordered
inputs canonicalize to one deduped, sorted list. -/
theorem unionFields_witness (hs : SortSpec) :
    unionFields (some [JsString.ofUtf16 "b", JsString.ofUtf16 "a"])
        (some [JsString.ofUtf16 "c", JsString.ofUtf16 "a"]) =
      pure (some [JsString.ofUtf16 "a", JsString.ofUtf16 "b", JsString.ofUtf16 "c"]) := by
  obtain ⟨r, h, hp, hsort⟩ := unionFields_some hs [JsString.ofUtf16 "b", JsString.ofUtf16 "a"]
    [JsString.ofUtf16 "c", JsString.ofUtf16 "a"]
  rw [h]
  have hd : dedupStrings ([JsString.ofUtf16 "b", JsString.ofUtf16 "a"] ++
      [JsString.ofUtf16 "c", JsString.ofUtf16 "a"]) =
      [JsString.ofUtf16 "b", JsString.ofUtf16 "a", JsString.ofUtf16 "c"] := by
    rw [dedupStrings_eq]
    decide
  rw [hd] at hp
  have hp' : r.Perm [JsString.ofUtf16 "a", JsString.ofUtf16 "b", JsString.ofUtf16 "c"] :=
    hp.trans (by decide)
  have hsorted : [JsString.ofUtf16 "a", JsString.ofUtf16 "b", JsString.ofUtf16 "c"].Pairwise
      (fun x y => x.le y = true) := by decide
  rw [List.Perm.eq_of_pairwise (fun x y _ _ h h' => le_antisymm' x y h h') hsort hsorted hp']

/-- The legacy commutativity witness, now an instance of the general theorem. -/
theorem unionFields_comm_witness (hs : SortSpec) :
    unionFields (some [JsString.ofUtf16 "b", JsString.ofUtf16 "a"])
        (some [JsString.ofUtf16 "c", JsString.ofUtf16 "a"]) =
      unionFields (some [JsString.ofUtf16 "c", JsString.ofUtf16 "a"])
        (some [JsString.ofUtf16 "b", JsString.ofUtf16 "a"]) :=
  unionFields_comm hs _ _

/-- EV-11 witness: the order is the UTF-16 code-unit order, not the code-point order.
`"😀"` (U+1F600, units D83D DE00) sorts BEFORE `"\uFF5E"` (unit FF5E) in JS although its
code point is larger; the legacy `String`-order model would put them the other way. -/
theorem unionFields_utf16_order (hs : SortSpec) :
    unionFields (some [JsString.ofUtf16 "\uFF5E"]) (some [JsString.ofUtf16 "😀"]) =
      pure (some [JsString.ofUtf16 "😀", JsString.ofUtf16 "\uFF5E"]) := by
  obtain ⟨r, h, hp, hsort⟩ := unionFields_some hs [JsString.ofUtf16 "\uFF5E"]
    [JsString.ofUtf16 "😀"]
  rw [h]
  have hd : dedupStrings ([JsString.ofUtf16 "\uFF5E"] ++ [JsString.ofUtf16 "😀"]) =
      [JsString.ofUtf16 "\uFF5E", JsString.ofUtf16 "😀"] := by
    rw [dedupStrings_eq]
    decide
  rw [hd] at hp
  have hp' : r.Perm [JsString.ofUtf16 "😀", JsString.ofUtf16 "\uFF5E"] :=
    hp.trans (List.Perm.swap _ _ _)
  have hsorted : [JsString.ofUtf16 "😀", JsString.ofUtf16 "\uFF5E"].Pairwise
      (fun x y => x.le y = true) := by decide
  rw [List.Perm.eq_of_pairwise (fun x y _ _ h h' => le_antisymm' x y h h') hsort hsorted hp']

/-- The two strings of the previous witness really are ordered against the code-point
order: `"😀" < "\uFF5E"` in JS (`JsString.lt`), while their code points compare the other
way. -/
theorem astral_before_bmp_high :
    (JsString.ofUtf16 "😀").lt (JsString.ofUtf16 "\uFF5E") = true ∧
      ('\uFF5E'.toNat < '😀'.toNat) := by
  refine ⟨by decide, by decide⟩

end TsLeanProofs.VisibleFields
