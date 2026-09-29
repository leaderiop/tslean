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

## Not ported (front-end refusal, recorded in `fixtures/golden/tsir/manifest.json`)

`join` and `meet` (`v:apps/security-label.ts#join|#meet`) are refused with
TSL-E213 and are absent from the emitted module, so `join_dominates_left`,
`join_dominates_right` and `mem_dedupStrings` (a fact about the `new Set`
dedup that `join`/`meet` use) cannot be stated over generated code.  See
`.plan/reports/P2-proof-port/T-P2-11b.md`.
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

end TsLeanProofs.SecurityLabel
