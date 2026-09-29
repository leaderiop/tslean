import TsLean
import TsLean.Set
import TsLeanCorpus.External
import TsLeanCorpus.Apps.SecurityLabel

/-!
# SecurityLabel — proofs over the GENERATED corpus (T-P2-11b)

Every theorem below is stated over the emitted definitions
`TsLeanCorpus.Apps.SecurityLabel.{covers, compareLabels, labelDominates}`
(`lean/TsLeanCorpus/Apps/SecurityLabel.lean`), not over a re-derived model.

## Assumptions (named, never silent)

`covers` calls two library operations the facade does not model, so they are
`opaque` constants in `TsLeanCorpus.External` and therefore uninterpreted.
A theorem about `covers` (and about `compareLabels`/`labelDominates`, which
call it) relies on them ONLY through these two explicit hypotheses:

* `EverySpec`  — `ext_es_ReadonlyArray_prototype_every` is `Array.prototype.every`
  (ECMA-262 §23.1.3.6): left to right, stop at the first falsy callback result,
  propagate a fault.
* `SetHasSpec` — `ext_es_Set_prototype_has` is `Set.prototype.has` on the model set
  (`JsSet.has`, SameValueZero).

## `join` / `meet` (T-P2-21)

`join` and `meet` are emitted since T-P2-18.  The final section of this file
states the legacy `join_dominates_left`, `join_dominates_right` and
`mem_dedupStrings` over them, with two extra assumptions/preconditions:

* integral levels (`a.level = .int i`, `b.level = .int j`): NaN and a
  fractional level break the claim (`join_nan_level_not_dominates`,
  `join_frac_level_fails` are the counter-witnesses);
* `FilterSpec` — `ext_es_ReadonlyArray_prototype_filter` is
  `Array.prototype.filter` (`TsLean.Array.filterM`), used by `meet` only.
  `join` uses no external.

See `.plan/reports/P2-proof-port/T-P2-21.md`.
-/

namespace TsLeanProofs.SecurityLabel

open TsLean TsLeanCorpus.Apps.SecurityLabel

/-- Reference semantics of `Array.prototype.every` over the `JsResult` carrier. -/
def everyM {ε α : Type} : List α → (α → JsResult ε Bool) → JsResult ε Bool
  | [], _ => pure true
  | x :: xs, p => do
      let b ← p x
      if b then everyM xs p else pure false

/-- ASSUMPTION: the uninterpreted `every` external agrees with `everyM`
(at the instantiation `covers` uses). -/
def EverySpec : Prop :=
  ∀ (xs : List JsString) (p : JsString → JsResult TslValue Bool),
    TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_every_2e32d59c xs p = everyM xs p

/-- ASSUMPTION: the uninterpreted `Set.prototype.has` external is the model's `JsSet.has`. -/
def SetHasSpec : Prop :=
  ∀ (s : JsSet) (c : JsString),
    TsLeanCorpus.External.ext_es_Set_prototype_has_c5f85306 (ε := TslValue) s c
      = pure (s.has (.str c))

theorem sameValueZero_str (k : JsKey) (c : JsString) :
    k.sameValueZero (.str c) = true ↔ k = .str c := by
  cases k with
  | num v => simp [JsKey.sameValueZero]
  | bool v => simp [JsKey.sameValueZero]
  | str v =>
    simp only [JsKey.sameValueZero, beq_iff_eq, JsKey.str.injEq]
    constructor
    · intro h; cases v; cases c; simp_all
    · intro h; subst h; rfl

/-- On string keys the model's `Set.has` is list membership. -/
theorem has_str_iff (s : JsSet) (c : JsString) :
    s.has (.str c) = true ↔ JsKey.str c ∈ s.entries := by
  simp [JsSet.has, sameValueZero_str, List.any_eq_true]

theorem add_str_mem (s : JsSet) (v c : JsString) :
    JsKey.str c ∈ (s.add (.str v)).entries ↔ JsKey.str c ∈ s.entries ∨ c = v := by
  by_cases h : s.has (.str v) = true
  · have hm := (has_str_iff s v).1 h
    simp only [JsSet.add, h, ite_true]
    constructor
    · intro h'; exact Or.inl h'
    · rintro (h' | rfl)
      · exact h'
      · exact hm
  · have h' : s.has (.str v) = false := by simpa using h
    simp [JsSet.add, h']

theorem foldl_add_str_mem (xs : List JsString) (s : JsSet) (c : JsString) :
    JsKey.str c ∈ (List.foldl JsSet.add s (List.map JsKey.str xs)).entries
      ↔ JsKey.str c ∈ s.entries ∨ c ∈ xs := by
  induction xs generalizing s with
  | nil => simp
  | cons x xs ih =>
    simp only [List.map_cons, List.foldl_cons, ih, add_str_mem, List.mem_cons, or_assoc]

/-- The model set built by `covers` (`new Set(wider)`) holds exactly `wider`. -/
theorem has_ofValues_str (wider : List JsString) (c : JsString) :
    (JsSet.ofValues (List.map JsKey.str wider)).has (.str c) = decide (c ∈ wider) := by
  have := foldl_add_str_mem wider JsSet.empty c
  simp only [JsSet.empty, List.not_mem_nil, false_or] at this
  rw [Bool.eq_iff_iff, has_str_iff]
  simpa [JsSet.ofValues, JsSet.empty] using this

theorem everyM_pure {ε α : Type} (xs : List α) (f : α → Bool) :
    everyM (ε := ε) xs (fun c => pure (f c)) = pure (xs.all f) := by
  induction xs with
  | nil => simp [everyM]
  | cons x xs ih =>
    simp only [everyM, pure_bind, List.all_cons]
    cases f x <;> simp [ih]

/-- `covers` computes the membership test on the emitted code: it never
faults or diverges and returns `narrower.all (· ∈ wider)`.  (Empty
`narrower` short-circuits to `true`, which agrees.) -/
theorem covers_eq (hE : EverySpec) (hH : SetHasSpec) (wider narrower : List JsString) :
    covers wider narrower = pure (narrower.all (fun c => decide (c ∈ wider))) := by
  have hE' : ∀ (xs : List JsString) (p : JsString → JsResult TslValue Bool),
      TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_every_2e32d59c xs p = everyM xs p := hE
  have hH' : ∀ (s : JsSet) (c : JsString),
      TsLeanCorpus.External.ext_es_Set_prototype_has_c5f85306 (ε := TslValue) s c
        = pure (s.has (.str c)) := hH
  unfold covers
  simp only [JsNum.strictEq, TsLean.Array.length, hE', hH', has_ofValues_str, pure_bind]
  cases narrower with
  | nil => simp
  | cons n ns =>
    have hne : (decide ((↑((n :: ns).length) : Int) = 0)) = false := by
      apply decide_eq_false; simp only [List.length_cons]; omega
    simp only [hne, everyM_pure]
    simp

/-- INV-PILOT-004 support (legacy `covers_of_subset`): if every element of
`narrower` is in `wider`, `covers wider narrower` returns `true`. -/
theorem covers_of_subset (hE : EverySpec) (hH : SetHasSpec) (wider narrower : List JsString)
    (h : ∀ y, y ∈ narrower → y ∈ wider) :
    covers wider narrower = pure true := by
  have : narrower.all (fun c => decide (c ∈ wider)) = true := by
    simp only [List.all_eq_true, decide_eq_true_eq]; exact h
  rw [covers_eq hE hH, this]

/-- Converse of `covers_of_subset`: a `true` result means the subset holds. -/
theorem subset_of_covers (hE : EverySpec) (hH : SetHasSpec) (wider narrower : List JsString)
    (h : covers wider narrower = pure true) : ∀ y, y ∈ narrower → y ∈ wider := by
  rw [covers_eq hE hH] at h
  have h2 : narrower.all (fun c => decide (c ∈ wider)) = true := by
    have h3 : (some (Except.ok (narrower.all (fun c => decide (c ∈ wider)))) :
        Option (Except (JsFault TslValue) Bool)) = some (Except.ok true) := congrArg ExceptT.run h
    exact Except.ok.inj (Option.some.inj h3)
  simpa [List.all_eq_true] using h2

/-- Negative form: a compartment of `narrower` missing from `wider` makes
`covers` return `false`. -/
theorem covers_of_not_subset (hE : EverySpec) (hH : SetHasSpec) (wider narrower : List JsString)
    (h : ¬ ∀ y, y ∈ narrower → y ∈ wider) :
    covers wider narrower = pure false := by
  have : narrower.all (fun c => decide (c ∈ wider)) = false := by
    simpa [List.all_eq_true] using h
  rw [covers_eq hE hH, this]

/-- The precondition of the level comparison: both levels are integral numbers
(always the case for real labels; NaN and non-integral levels are NOT, see
`labelDominates_nan_level`) with `b`'s no larger than `a`'s. -/
def LevelGe (a b : Record_RecordCompartmentsLevel) : Prop :=
  ∃ i j : Int, a.level = .int i ∧ b.level = .int j ∧ j ≤ i

/-- Legacy `labelDominates_of_dominates`: an integral level at least `b`'s and a
covering compartment set make `labelDominates a b` return `true`, for every
label. -/
theorem labelDominates_of_dominates (hE : EverySpec) (hH : SetHasSpec)
    (a b : Record_RecordCompartmentsLevel) (hlvl : LevelGe a b)
    (hcov : ∀ y, y ∈ b.compartments → y ∈ a.compartments) :
    labelDominates a b = pure true := by
  obtain ⟨i, j, ha, hb, hij⟩ := hlvl
  have hc := covers_of_subset hE hH a.compartments b.compartments hcov
  by_cases hrev : (∀ y, y ∈ a.compartments → y ∈ b.compartments) ∧ i ≤ j
  · -- "Equal"
    have hc' := covers_of_subset hE hH b.compartments a.compartments hrev.1
    simp [labelDominates, compareLabels, ha, hb, hij, hrev.2, hc, hc', JsNum.ge, JsNum.le]
  · have hn : ¬ ((∀ y, y ∈ a.compartments → y ∈ b.compartments) ∧ i ≤ j) := hrev
    by_cases hcv : ∀ y, y ∈ a.compartments → y ∈ b.compartments
    · have hc' := covers_of_subset hE hH b.compartments a.compartments hcv
      have hji : ¬ i ≤ j := fun h => hn ⟨hcv, h⟩
      simp [labelDominates, compareLabels, ha, hb, hij, hji, hc, hc', JsNum.ge, JsNum.le]
    · have hc' := covers_of_not_subset hE hH b.compartments a.compartments hcv
      simp [labelDominates, compareLabels, ha, hb, hij, hc, hc', JsNum.ge, JsNum.le]

/-- Legacy `labelDominates_refl`, restated with the precondition the TS program
actually needs: a label whose level is an integral number dominates itself. -/
theorem labelDominates_refl (hE : EverySpec) (hH : SetHasSpec)
    (a : Record_RecordCompartmentsLevel) (i : Int) (hi : a.level = .int i) :
    labelDominates a a = pure true :=
  labelDominates_of_dominates hE hH a a ⟨i, i, hi, hi, Int.le_refl i⟩ (fun _ h => h)

/-- Satisfiability witness for the reflexivity precondition. -/
example : ∃ a : Record_RecordCompartmentsLevel, a.level = .int 3 :=
  ⟨{ compartments := [], level := .int 3 }, rfl⟩

/-- The legacy (Nat) reflexivity is FALSE for the TS program: a label whose
level is NaN does not dominate itself (`NaN >= NaN` is `false`), so the
`i` precondition of `labelDominates_refl` cannot be dropped.  Needs no
assumption on the externals (`&&` short-circuits before `covers`). -/
theorem labelDominates_nan_level (cs : List JsString) :
    labelDominates ({ compartments := cs, level := .nan } : Record_RecordCompartmentsLevel)
      { compartments := cs, level := .nan } = pure false := by
  have h1 : (JsString.ofUtf16 "Incomparable" == JsString.ofUtf16 "Equal") = false := by decide
  have h2 : (JsString.ofUtf16 "Incomparable" == JsString.ofUtf16 "Dominates") = false := by decide
  simp [labelDominates, compareLabels, JsNum.ge, JsNum.le, h1, h2]

/-- `compareLabels` is the identity on equal integral-level, mutually covering
labels: "Equal". -/
theorem compareLabels_equal (hE : EverySpec) (hH : SetHasSpec)
    (a b : Record_RecordCompartmentsLevel) (i : Int)
    (ha : a.level = .int i) (hb : b.level = .int i)
    (h1 : ∀ y, y ∈ b.compartments → y ∈ a.compartments)
    (h2 : ∀ y, y ∈ a.compartments → y ∈ b.compartments) :
    compareLabels a b = pure (JsString.ofUtf16 "Equal") := by
  have c1 := covers_of_subset hE hH _ _ h1
  have c2 := covers_of_subset hE hH _ _ h2
  simp [compareLabels, ha, hb, c1, c2, JsNum.ge, JsNum.le]

/-! ## `join` / `meet` over the emitted definitions (T-P2-21) -/

/-- The emitted dedup, verbatim from `join`/`meet`: `[...new Set(xs)]` over string
compartments, i.e. the string keys of `JsSet.values (JsSet.ofValues (xs.map .str))`. -/
abbrev dedupStrings (xs : List JsString) : List JsString :=
  List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none)
    (TsLean.JsSet.values (TsLean.JsSet.ofValues (List.map TsLean.JsKey.str xs)))

/-- Legacy `mem_dedupStrings`, over the emitted dedup: `new Set(xs)` preserves
membership. Uses no external. -/
theorem mem_dedupStrings (xs : List JsString) (c : JsString) : c ∈ dedupStrings xs ↔ c ∈ xs := by
  have h := foldl_add_str_mem xs JsSet.empty c
  simp only [JsSet.empty, List.not_mem_nil, false_or] at h
  have h' : JsKey.str c ∈ (JsSet.ofValues (List.map JsKey.str xs)).entries ↔ c ∈ xs := by
    simpa [JsSet.ofValues, JsSet.empty] using h
  rw [← h']
  simp only [dedupStrings, JsSet.values, List.mem_filterMap]
  constructor
  · rintro ⟨k, hk, hkc⟩
    cases k with
    | str x => simp at hkc; subst hkc; exact hk
    | num v => simp at hkc
    | bool v => simp at hkc
  · intro hk; exact ⟨.str c, hk, rfl⟩

/-- `Math.max` on two integral levels (`JsNum.max`, ECMA-262 §21.3.2.26). -/
theorem max_int {ε : Type} (i j : Int) :
    (TsLean.Math.max [JsNum.int i, JsNum.int j] : JsResult ε JsNum)
      = pure (.int (if i ≤ j then j else i)) := rfl

/-- `Math.min` on two integral levels. -/
theorem min_int {ε : Type} (i j : Int) :
    (TsLean.Math.min [JsNum.int i, JsNum.int j] : JsResult ε JsNum)
      = pure (.int (if i ≤ j then i else j)) := rfl

/-- Closed form of the emitted `join` on integral levels: it never faults, the level
is the larger one and the compartments are the deduped union. No external. -/
theorem join_eq {ε : Type} (a b : Record_RecordCompartmentsLevel) (i j : Int)
    (ha : a.level = .int i) (hb : b.level = .int j) :
    join (ε := ε) a b = pure
      ({ level := .int (if i ≤ j then j else i),
         compartments := dedupStrings (a.compartments ++ b.compartments) } :
        Record_RecordCompartmentsLevel) := by
  unfold join
  rw [ha, hb, max_int]
  simp only [pure_bind]
  rfl

/-- Legacy `join_dominates_left` (INV-PILOT-004, ADR-QD-029), over the emitted
`join`: the join of two labels with integral levels dominates the left operand. -/
theorem join_dominates_left (hE : EverySpec) (hH : SetHasSpec)
    (a b : Record_RecordCompartmentsLevel) (i j : Int)
    (ha : a.level = .int i) (hb : b.level = .int j) :
    (join a b >>= fun m => labelDominates m a) = (pure true : JsResult TslValue Bool) := by
  rw [join_eq a b i j ha hb]
  simp only [pure_bind]
  refine labelDominates_of_dominates hE hH _ a ⟨_, i, rfl, ha, ?_⟩ ?_
  · split <;> omega
  · intro y hy
    exact (mem_dedupStrings _ y).2 (List.mem_append_left _ hy)

/-- Legacy `join_dominates_right`, the dual. -/
theorem join_dominates_right (hE : EverySpec) (hH : SetHasSpec)
    (a b : Record_RecordCompartmentsLevel) (i j : Int)
    (ha : a.level = .int i) (hb : b.level = .int j) :
    (join a b >>= fun m => labelDominates m b) = (pure true : JsResult TslValue Bool) := by
  rw [join_eq a b i j ha hb]
  simp only [pure_bind]
  refine labelDominates_of_dominates hE hH _ b ⟨_, j, rfl, hb, ?_⟩ ?_
  · split <;> omega
  · intro y hy
    exact (mem_dedupStrings _ y).2 (List.mem_append_right _ hy)

/-- Satisfiability witness for the integral-level precondition of the `join`
theorems: a concrete pair, and `join` on it. -/
example : ∃ a b : Record_RecordCompartmentsLevel, a.level = .int 2 ∧ b.level = .int 1 :=
  ⟨{ compartments := [JsString.ofUtf16 "A"], level := .int 2 },
    { compartments := [JsString.ofUtf16 "B"], level := .int 1 }, rfl, rfl⟩

/-- Concrete run of the emitted `join` (ADR-QD-029 witness): `(2,[A])` joined with
`(1,[B])` is `(2,[A,B])`, so the under-classifying "higher level's own
compartments" label `(2,[A])` is strictly below it in the compartment set. -/
theorem join_witness :
    join (ε := TslValue) { compartments := [JsString.ofUtf16 "A"], level := .int 2 }
      { compartments := [JsString.ofUtf16 "B"], level := .int 1 }
      = pure { compartments := [JsString.ofUtf16 "A", JsString.ofUtf16 "B"], level := .int 2 } := by
  rw [join_eq _ _ 2 1 rfl rfl]
  have hd : dedupStrings ([JsString.ofUtf16 "A"] ++ [JsString.ofUtf16 "B"])
      = [JsString.ofUtf16 "A", JsString.ofUtf16 "B"] := by decide
  simp only [hd]
  rfl

/-- The integral precondition cannot be dropped (NaN): with a NaN level on the left,
`Math.max` is NaN and the join does NOT dominate `a` (`NaN >= x` is false both ways,
so the ordering is "Incomparable"). No assumption on the externals is needed
(`&&` short-circuits before `covers`). -/
theorem join_nan_level_not_dominates (a b : Record_RecordCompartmentsLevel)
    (ha : a.level = .nan) :
    (join a b >>= fun m => labelDominates m a) = (pure false : JsResult TslValue Bool) := by
  have h1 : (JsString.ofUtf16 "Incomparable" == JsString.ofUtf16 "Equal") = false := by decide
  have h2 : (JsString.ofUtf16 "Incomparable" == JsString.ofUtf16 "Dominates") = false := by decide
  have hm : (TsLean.Math.max [a.level, b.level] : JsResult TslValue JsNum) = pure .nan := by
    rw [ha]; cases hb : b.level <;> rfl
  unfold join
  simp only [hm, pure_bind]
  simp [labelDominates, compareLabels, ha, JsNum.ge, JsNum.le, h1, h2]

/-- The integral precondition cannot be dropped (fractional level): with a fractional
level and an integral one the emitted `join` leaves the verified model
(`failModel .nonIntegral`) instead of returning a label. -/
theorem join_frac_level_fails (a b : Record_RecordCompartmentsLevel) (j : Int)
    (ha : a.level = .frac) (hb : b.level = .int j) :
    (join a b : JsResult TslValue Record_RecordCompartmentsLevel)
      = TsLean.failModel .nonIntegral := by
  unfold join
  rw [ha, hb]
  rfl

/-! ### `meet` (uses the opaque `filter` external, through `FilterSpec` only) -/

/-- ASSUMPTION: the uninterpreted `Array.prototype.filter` external (at
`string[]`, `string -> boolean`) is the model's monadic filter `TsLean.Array.filterM`.
Satisfiable: `TsLean.Array.filterM` has exactly the external's signature
(`scratch check` in the T-P2-21 report). Stated at the fault type `ε` that
`meet` is instantiated with. -/
def FilterSpec (ε : Type) : Prop :=
  ∀ (xs : List JsString) (p : JsString → JsResult ε Bool),
    TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_filter_52a44e9a xs p
      = TsLean.Array.filterM p xs

/-- Satisfiability of `FilterSpec`'s statement shape: the reference function has the
external's exact signature, so the hypothesis is inhabited by an interpretation
of the external (it cannot be proved of the `opaque` constant itself). -/
example (ε : Type) : (xs : List JsString) → (p : JsString → JsResult ε Bool) →
    JsResult ε (List JsString) := fun xs p => TsLean.Array.filterM p xs

theorem filterM_pure {ε α : Type} (xs : List α) (q : α → Bool) :
    TsLean.Array.filterM (ε := ε) (fun x => pure (q x)) xs = pure (xs.filter q) := by
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    simp only [TsLean.Array.filterM, pure_bind, ih, List.filter_cons]

/-- Closed form of the emitted `meet` on integral levels, given the two named
hypotheses on the externals. -/
theorem meet_eq (hF : FilterSpec TslValue) (hH : SetHasSpec)
    (a b : Record_RecordCompartmentsLevel) (i j : Int)
    (ha : a.level = .int i) (hb : b.level = .int j) :
    meet (ε := TslValue) a b = pure
      ({ level := .int (if i ≤ j then i else j),
         compartments := dedupStrings
           (a.compartments.filter (fun c => decide (c ∈ b.compartments))) } :
        Record_RecordCompartmentsLevel) := by
  have hF' : ∀ (xs : List JsString) (p : JsString → JsResult TslValue Bool),
      TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_filter_52a44e9a xs p
        = TsLean.Array.filterM p xs := hF
  have hH' : ∀ (s : JsSet) (c : JsString),
      TsLeanCorpus.External.ext_es_Set_prototype_has_c5f85306 (ε := TslValue) s c
        = pure (s.has (.str c)) := hH
  unfold meet
  rw [ha, hb, min_int]
  simp only [pure_bind, hF', hH', has_ofValues_str, filterM_pure]
  rfl

/-- `meet` is a lower bound (left): `a` dominates `meet a b`, for integral levels. -/
theorem meet_lower_bound_left (hE : EverySpec) (hH : SetHasSpec) (hF : FilterSpec TslValue)
    (a b : Record_RecordCompartmentsLevel) (i j : Int)
    (ha : a.level = .int i) (hb : b.level = .int j) :
    (meet a b >>= fun m => labelDominates a m) = (pure true : JsResult TslValue Bool) := by
  rw [meet_eq hF hH a b i j ha hb]
  simp only [pure_bind]
  refine labelDominates_of_dominates hE hH a _ ⟨i, _, ha, rfl, ?_⟩ ?_
  · split <;> omega
  · intro y hy
    exact (List.mem_filter.1 ((mem_dedupStrings _ y).1 hy)).1

/-- `meet` is a lower bound (right): `b` dominates `meet a b`. -/
theorem meet_lower_bound_right (hE : EverySpec) (hH : SetHasSpec) (hF : FilterSpec TslValue)
    (a b : Record_RecordCompartmentsLevel) (i j : Int)
    (ha : a.level = .int i) (hb : b.level = .int j) :
    (meet a b >>= fun m => labelDominates b m) = (pure true : JsResult TslValue Bool) := by
  rw [meet_eq hF hH a b i j ha hb]
  simp only [pure_bind]
  refine labelDominates_of_dominates hE hH b _ ⟨j, _, hb, rfl, ?_⟩ ?_
  · split <;> omega
  · intro y hy
    simpa using (List.mem_filter.1 ((mem_dedupStrings _ y).1 hy)).2

end TsLeanProofs.SecurityLabel
