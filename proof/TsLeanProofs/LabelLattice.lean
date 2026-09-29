import TsLean
import TsLeanCorpus.Apps.LabelLattice

/-!
# LabelLattice — proofs about the GENERATED corpus (T-P2-11a)

Every theorem below is stated over the emitted definitions in
`lean/TsLeanCorpus/Apps/LabelLattice.lean` (`covers`, `compareLabels`,
`joinLabel`, `labelDominates`, `meetLabel`) through `run`, the JsResult
observer. Nothing here re-derives the legacy `EL.LabelLattice` model.

## Named hypotheses (the ONLY assumptions; nothing else is assumed)

* `ExtFindSpec` — the opaque external `ext_es_ReadonlyArray_prototype_find_a4151eb7`
  (JS `Array.prototype.find` over `string[]`) behaves as the library's `Array.findM`.
* `ExtFilterSpec` — the opaque external `ext_es_ReadonlyArray_prototype_filter_52a44e9a`
  (JS `Array.prototype.filter`) behaves as the library's `Array.filterM`.

The externals are `opaque` (uninterpreted) in `TsLeanCorpus/External.lean`; a
theorem takes these as explicit hypotheses `hf`/`hl` and never uses them
silently. `covers` and `compareLabels`/`labelDominates` need only `hf`; join and
meet need both.

## Level preconditions

`level` is a `JsNum`, not a `Nat`. Statements that compare levels take
`a.level = .int m` (an integral Number; `isSafeInt` is NOT needed because
`JsNum.le` on two `int`s is exact). Legacy Nat hid the other cases; see
`nan_level_not_dominates_self` and `frac_level_faults` for what happens outside
this domain.

## Record types

`Record_SecLabel` is the canonical shape `{compartments, level}` (coarser than
TS, T-P2-09-F4). No statement relies on the record TYPE for identity; the
ordering tag is the field VALUE of `compareLabels`'s result (`ordEqual` …).
-/

open TsLean
open TsLeanCorpus.Apps.LabelLattice

namespace TsLeanProofs.LabelLattice

def ExtFindSpec : Prop :=
  ∀ (ε : Type) (xs : List JsString) (p : JsString → JsResult ε Bool),
    TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_a4151eb7 xs p
      = TsLean.Array.findM p xs

def ExtFilterSpec : Prop :=
  ∀ (ε : Type) (xs : List JsString) (p : JsString → JsResult ε Bool),
    TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_filter_52a44e9a xs p
      = TsLean.Array.filterM p xs

theorem find_none_iff (o : List JsString) (c : JsString) :
    (o.find? (fun x => x == c)) = none ↔ c ∉ o := by
  simp [List.find?_eq_none]
  constructor
  · intro h hc; exact h c hc rfl
  · intro h x hx hxc; exact h (hxc ▸ hx)

theorem covers_run (hf : ExtFindSpec) (o i : List JsString) :
    run (covers o i) = some (.ok (decide (∀ c ∈ i, c ∈ o))) := by
  have hin : ∀ c : JsString,
      run (do
        let f ← TsLean.Array.findM (ε := TslValue) (fun x => (pure (x == c) : JsResult TslValue Bool)) o
        pure f.isNone : JsResult TslValue Bool) = some (.ok ((o.find? (fun x => x == c)).isNone)) := by
    intro c
    simp only [run_bind, TsLean.Array.findM_pure_total _ (fun x => x == c) (fun x => run_pure _) o]
    rfl
  unfold ExtFindSpec at hf
  unfold covers
  simp only [hf]
  rw [run_bind, TsLean.Array.findM_pure_total _ (fun c => (o.find? (fun x => x == c)).isNone) hin i]
  simp only [run_pure, Option.bind_some]
  congr 2
  rw [Bool.eq_iff_iff]
  simp only [Option.isNone_iff_eq_none, List.find?_eq_none, Bool.not_eq_true, decide_eq_true_eq]
  constructor
  · intro h c hc
    by_cases hco : c ∈ o
    · exact hco
    · exact absurd (find_none_iff o c |>.mpr hco) (by simpa using h c hc)
  · intro h c hc
    simpa [find_none_iff] using (h c hc)


def ordEqual : JsString := JsString.ofUtf16 "Equal"
def ordDominates : JsString := JsString.ofUtf16 "Dominates"
def ordDominatedBy : JsString := JsString.ofUtf16 "DominatedBy"
def ordIncomparable : JsString := JsString.ofUtf16 "Incomparable"

theorem ge_int {ε : Type} (m n : Int) :
    (JsNum.ge (ε := ε) (.int m) (.int n)) = pure (decide (n ≤ m)) := rfl

theorem compareLabels_run (hf : ExtFindSpec) (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) :
    run (compareLabels a b) = some (.ok
      (if decide (n ≤ m) && decide (∀ c ∈ b.compartments, c ∈ a.compartments)
          && (decide (m ≤ n) && decide (∀ c ∈ a.compartments, c ∈ b.compartments))
        then ordEqual
       else if decide (n ≤ m) && decide (∀ c ∈ b.compartments, c ∈ a.compartments)
        then ordDominates
       else if decide (m ≤ n) && decide (∀ c ∈ a.compartments, c ∈ b.compartments)
        then ordDominatedBy
       else ordIncomparable)) := by
  unfold compareLabels
  rw [ha, hb]
  simp only [ge_int]
  have h1 : covers a.compartments b.compartments
      = pure (decide (∀ c ∈ b.compartments, c ∈ a.compartments)) := covers_run hf _ _
  have h2 : covers b.compartments a.compartments
      = pure (decide (∀ c ∈ a.compartments, c ∈ b.compartments)) := covers_run hf _ _
  simp only [h1, h2, pure_bind]
  cases decide (n ≤ m) <;> cases decide (m ≤ n) <;>
    cases decide (∀ c ∈ b.compartments, c ∈ a.compartments) <;>
    cases decide (∀ c ∈ a.compartments, c ∈ b.compartments) <;> rfl


@[simp] theorem ofUtf16_Equal : JsString.ofUtf16 "Equal" = ordEqual := rfl
@[simp] theorem ofUtf16_Dominates : JsString.ofUtf16 "Dominates" = ordDominates := rfl
@[simp] theorem ofUtf16_DominatedBy : JsString.ofUtf16 "DominatedBy" = ordDominatedBy := rfl
@[simp] theorem ofUtf16_Incomparable : JsString.ofUtf16 "Incomparable" = ordIncomparable := rfl

@[simp] theorem beq_ordEqual_ordEqual : (ordEqual == ordEqual) = true := by decide
@[simp] theorem beq_ordEqual_ordDominates : (ordEqual == ordDominates) = false := by decide
@[simp] theorem beq_ordEqual_ordDominatedBy : (ordEqual == ordDominatedBy) = false := by decide
@[simp] theorem beq_ordEqual_ordIncomparable : (ordEqual == ordIncomparable) = false := by decide
@[simp] theorem beq_ordDominates_ordEqual : (ordDominates == ordEqual) = false := by decide
@[simp] theorem beq_ordDominates_ordDominates : (ordDominates == ordDominates) = true := by decide
@[simp] theorem beq_ordDominates_ordDominatedBy : (ordDominates == ordDominatedBy) = false := by decide
@[simp] theorem beq_ordDominates_ordIncomparable : (ordDominates == ordIncomparable) = false := by decide
@[simp] theorem beq_ordDominatedBy_ordEqual : (ordDominatedBy == ordEqual) = false := by decide
@[simp] theorem beq_ordDominatedBy_ordDominates : (ordDominatedBy == ordDominates) = false := by decide
@[simp] theorem beq_ordDominatedBy_ordDominatedBy : (ordDominatedBy == ordDominatedBy) = true := by decide
@[simp] theorem beq_ordDominatedBy_ordIncomparable : (ordDominatedBy == ordIncomparable) = false := by decide
@[simp] theorem beq_ordIncomparable_ordEqual : (ordIncomparable == ordEqual) = false := by decide
@[simp] theorem beq_ordIncomparable_ordDominates : (ordIncomparable == ordDominates) = false := by decide
@[simp] theorem beq_ordIncomparable_ordDominatedBy : (ordIncomparable == ordDominatedBy) = false := by decide
@[simp] theorem beq_ordIncomparable_ordIncomparable : (ordIncomparable == ordIncomparable) = true := by decide

theorem labelDominates_run (hf : ExtFindSpec) (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) :
    run (labelDominates a b) = some (.ok
      (decide (n ≤ m) && decide (∀ c ∈ b.compartments, c ∈ a.compartments))) := by
  have hc : compareLabels a b = pure _ := compareLabels_run hf a b m n ha hb
  unfold labelDominates
  simp only [hc, pure_bind]
  cases hx : decide (n ≤ m) <;> cases hy : decide (m ≤ n) <;>
    cases hz : decide (∀ c ∈ b.compartments, c ∈ a.compartments) <;>
    cases hw : decide (∀ c ∈ a.compartments, c ∈ b.compartments) <;> simp

theorem find_isNone_iff (o : List JsString) (c : JsString) :
    (o.find? (fun x => x == c)).isNone = decide (c ∉ o) := by
  rw [Bool.eq_iff_iff]
  simp only [Option.isNone_iff_eq_none, decide_eq_true_eq]
  exact find_none_iff o c

theorem joinLabel_run (hf : ExtFindSpec) (hl : ExtFilterSpec) (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) :
    run (joinLabel a b) = some (.ok
      ({ level := if n ≤ m then a.level else b.level,
         compartments := a.compartments ++ b.compartments.filter (fun c => decide (c ∉ a.compartments)) }
        : Record_SecLabel)) := by
  unfold ExtFindSpec at hf
  unfold ExtFilterSpec at hl
  have hp : ∀ c : JsString,
      run (do
        let f ← TsLean.Array.findM (ε := TslValue) (fun x => (pure (x == c) : JsResult TslValue Bool)) a.compartments
        pure f.isNone : JsResult TslValue Bool) = some (.ok (decide (c ∉ a.compartments))) := by
    intro c
    simp only [run_bind, TsLean.Array.findM_pure_total _ (fun x => x == c) (fun x => run_pure _) a.compartments]
    simp only [Option.bind_some, run_pure, find_isNone_iff]
  unfold joinLabel
  rw [ha, hb]
  simp only [ge_int, hf, hl, pure_bind]
  rw [run_bind, TsLean.Array.filterM_pure_total _ (fun c => decide (c ∉ a.compartments)) hp b.compartments]
  simp only [Option.bind_some, run_pure]
  by_cases h : n ≤ m <;> simp [h]

theorem meetLabel_run {ε : Type} (hf : ExtFindSpec) (hl : ExtFilterSpec) (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n) :
    run (meetLabel (ε := ε) a b) = some (.ok
      ({ level := if n ≤ m then b.level else a.level,
         compartments := a.compartments.filter (fun c => decide (c ∈ b.compartments)) }
        : Record_SecLabel)) := by
  unfold ExtFindSpec at hf
  unfold ExtFilterSpec at hl
  have hp : ∀ c : JsString,
      run (do
        let f ← TsLean.Array.findM (ε := ε) (fun x => (pure (x == c) : JsResult ε Bool)) b.compartments
        pure (!f.isNone) : JsResult ε Bool) = some (.ok (decide (c ∈ b.compartments))) := by
    intro c
    simp only [run_bind, TsLean.Array.findM_pure_total _ (fun x => x == c) (fun x => run_pure _) b.compartments]
    simp only [Option.bind_some, run_pure, find_isNone_iff]
    simp
  unfold meetLabel
  rw [ha, hb]
  simp only [ge_int, hf, hl, pure_bind]
  rw [run_bind, TsLean.Array.filterM_pure_total _ (fun c => decide (c ∈ b.compartments)) hp a.compartments]
  simp only [Option.bind_some, run_pure]
  by_cases h : n ≤ m <;> simp [h]

/-! ## Semantic characterisations -/

theorem covers_iff (hf : ExtFindSpec) (o i : List JsString) :
    run (covers o i) = some (.ok true) ↔ ∀ c ∈ i, c ∈ o := by
  rw [covers_run hf]; simp

theorem covers_false_iff (hf : ExtFindSpec) (o i : List JsString) :
    run (covers o i) = some (.ok false) ↔ ¬ ∀ c ∈ i, c ∈ o := by
  rw [covers_run hf]; simp

theorem dom_iff (hf : ExtFindSpec) (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) :
    run (labelDominates a b) = some (.ok true)
      ↔ n ≤ m ∧ ∀ c ∈ b.compartments, c ∈ a.compartments := by
  rw [labelDominates_run hf a b m n ha hb]; simp

theorem dom_false_iff (hf : ExtFindSpec) (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) :
    run (labelDominates a b) = some (.ok false)
      ↔ ¬ (n ≤ m ∧ ∀ c ∈ b.compartments, c ∈ a.compartments) := by
  rw [labelDominates_run hf a b m n ha hb]; simp

/-! ## The membership web (legacy `find?` lemmas), over the external `find` -/

theorem find_run (hf : ExtFindSpec) (l : List JsString) (c : JsString) :
    run (TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_a4151eb7
      (ε := TslValue) l (fun o => pure (o == c))) = some (.ok (l.find? (fun x => x == c))) := by
  unfold ExtFindSpec at hf
  rw [hf]
  exact TsLean.Array.findM_pure_total _ (fun x => x == c) (fun x => run_pure _) l

theorem find_self_some (hf : ExtFindSpec) (l : List JsString) (c : JsString) (h : c ∈ l) :
    run (TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_a4151eb7
      (ε := TslValue) l (fun o => pure (o == c))) = some (.ok (some c)) := by
  rw [find_run hf]
  cases hfnd : l.find? (fun x => x == c) with
  | none => exact absurd h ((find_none_iff l c).mp hfnd)
  | some z =>
    have hz := List.find?_some hfnd
    have : z = c := by simpa using hz
    rw [this]

theorem find_eq_none_of_not_mem (hf : ExtFindSpec) (l : List JsString) (c : JsString) (h : c ∉ l) :
    run (TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_a4151eb7
      (ε := TslValue) l (fun o => pure (o == c))) = some (.ok none) := by
  rw [find_run hf, (find_none_iff l c).mpr h]

theorem mem_of_find_ne_none (hf : ExtFindSpec) {l : List JsString} {c : JsString}
    {r : Option JsString}
    (hrun : run (TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_a4151eb7
      (ε := TslValue) l (fun o => pure (o == c))) = some (.ok r))
    (h : r ≠ none) : c ∈ l := by
  rw [find_run hf] at hrun
  have hr : l.find? (fun x => x == c) = r := by
    have := Option.some.inj hrun
    exact (Except.ok.inj this)
  by_cases hc : c ∈ l
  · exact hc
  · exact absurd (hr ▸ (find_none_iff l c).mpr hc) h

theorem find_self_of_covers (hf : ExtFindSpec) (a b : List JsString)
    (h : run (covers a b) = some (.ok true)) :
    ∀ c ∈ b, run (TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_a4151eb7
      (ε := TslValue) a (fun o => pure (o == c))) = some (.ok (some c)) :=
  fun c hc => find_self_some hf a c ((covers_iff hf a b).mp h c hc)

theorem covers_refl (hf : ExtFindSpec) (l : List JsString) :
    run (covers l l) = some (.ok true) :=
  (covers_iff hf l l).mpr (fun _ hc => hc)

theorem covers_trans (hf : ExtFindSpec) (a b c : List JsString)
    (hab : run (covers a b) = some (.ok true)) (hbc : run (covers b c) = some (.ok true)) :
    run (covers a c) = some (.ok true) :=
  (covers_iff hf a c).mpr fun d hd =>
    (covers_iff hf a b).mp hab d ((covers_iff hf b c).mp hbc d hd)

theorem covers_single_true (hf : ExtFindSpec) (a : List JsString) (x : JsString)
    (h : run (TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_a4151eb7
      (ε := TslValue) a (fun o => pure (o == x))) = some (.ok (some x))) :
    run (covers a [x]) = some (.ok true) := by
  have hx : x ∈ a := mem_of_find_ne_none hf h (by simp)
  exact (covers_iff hf a [x]).mpr fun c hc => by
    rw [List.mem_singleton.mp hc]; exact hx

theorem covers_filter_self (hf : ExtFindSpec) (a : List JsString) (p : JsString → Bool) :
    run (covers a (a.filter p)) = some (.ok true) :=
  (covers_iff hf a _).mpr fun _ hc => (List.mem_filter.mp hc).1

theorem covers_append_left (hf : ExtFindSpec) (a b : List JsString) :
    run (covers (a ++ b) a) = some (.ok true) :=
  (covers_iff hf _ a).mpr fun _ hc => List.mem_append.mpr (Or.inl hc)

theorem covers_union_right (hf : ExtFindSpec) (a b : List JsString) :
    run (covers (a ++ b.filter (fun c => decide (c ∉ a))) b) = some (.ok true) := by
  refine (covers_iff hf _ b).mpr fun c hc => List.mem_append.mpr ?_
  by_cases hca : c ∈ a
  · exact Or.inl hca
  · exact Or.inr (List.mem_filter.mpr ⟨hc, by simpa using hca⟩)

theorem covers_filter_of (hf : ExtFindSpec) (a b : List JsString) :
    run (covers b (a.filter (fun c => decide (c ∈ b)))) = some (.ok true) :=
  (covers_iff hf b _).mpr fun _ hc => by simpa using (List.mem_filter.mp hc).2

/-! ## The order on labels -/

theorem label_dominates_of (hf : ExtFindSpec) (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) (hlev : n ≤ m)
    (hcov : run (covers a.compartments b.compartments) = some (.ok true)) :
    run (labelDominates a b) = some (.ok true) :=
  (dom_iff hf a b m n ha hb).mpr ⟨hlev, (covers_iff hf _ _).mp hcov⟩

theorem covers_of_labelDominates (hf : ExtFindSpec) (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n)
    (h : run (labelDominates a b) = some (.ok true)) :
    run (covers a.compartments b.compartments) = some (.ok true) ∧ n ≤ m :=
  let h' := (dom_iff hf a b m n ha hb).mp h
  ⟨(covers_iff hf _ _).mpr h'.2, h'.1⟩

theorem label_dominates_reflexive (hf : ExtFindSpec) (a : Record_SecLabel) (m : Int)
    (ha : a.level = .int m) :
    run (labelDominates a a) = some (.ok true) :=
  (dom_iff hf a a m m ha ha).mpr ⟨Int.le_refl m, fun _ hc => hc⟩

theorem equal_labels_dominates_both (hf : ExtFindSpec) (a b : Record_SecLabel) (m : Int)
    (ha : a.level = .int m) (hlev : a.level = b.level)
    (hcomp : a.compartments = b.compartments) :
    run (labelDominates a b) = some (.ok true) ∧ run (labelDominates b a) = some (.ok true) := by
  have hb : b.level = .int m := hlev ▸ ha
  constructor
  · exact (dom_iff hf a b m m ha hb).mpr ⟨Int.le_refl m, fun c hc => hcomp ▸ hc⟩
  · exact (dom_iff hf b a m m hb ha).mpr ⟨Int.le_refl m, fun c hc => hcomp ▸ hc⟩

theorem label_dominates_transitive (hf : ExtFindSpec) (a b c : Record_SecLabel) (ma mb mc : Int)
    (ha : a.level = .int ma) (hb : b.level = .int mb) (hc : c.level = .int mc)
    (hab : run (labelDominates a b) = some (.ok true))
    (hbc : run (labelDominates b c) = some (.ok true)) :
    run (labelDominates a c) = some (.ok true) := by
  obtain ⟨h1, h2⟩ := (dom_iff hf a b ma mb ha hb).mp hab
  obtain ⟨h3, h4⟩ := (dom_iff hf b c mb mc hb hc).mp hbc
  exact (dom_iff hf a c ma mc ha hc).mpr ⟨Int.le_trans h3 h1, fun d hd => h2 d (h4 d hd)⟩

theorem mutual_dominance_forces_equal_level (hf : ExtFindSpec) (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n)
    (hab : run (labelDominates a b) = some (.ok true))
    (hba : run (labelDominates b a) = some (.ok true)) :
    a.level = b.level := by
  have h1 := ((dom_iff hf a b m n ha hb).mp hab).1
  have h2 := ((dom_iff hf b a n m hb ha).mp hba).1
  rw [ha, hb, Int.le_antisymm h2 h1]

theorem mutual_dominance_forces_mutual_covers (hf : ExtFindSpec) (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n)
    (hab : run (labelDominates a b) = some (.ok true))
    (hba : run (labelDominates b a) = some (.ok true)) :
    run (covers a.compartments b.compartments) = some (.ok true)
      ∧ run (covers b.compartments a.compartments) = some (.ok true) :=
  ⟨(covers_of_labelDominates hf a b m n ha hb hab).1,
   (covers_of_labelDominates hf b a n m hb ha hba).1⟩

theorem incomparable_denies_both_ways (hf : ExtFindSpec) (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) (x y : JsString)
    (hxin : run (covers b.compartments [x]) = some (.ok true))
    (hxout : run (covers a.compartments [x]) = some (.ok false))
    (hyin : run (covers a.compartments [y]) = some (.ok true))
    (hyout : run (covers b.compartments [y]) = some (.ok false)) :
    run (labelDominates a b) = some (.ok false) ∧ run (labelDominates b a) = some (.ok false) := by
  have hxb : x ∈ b.compartments := (covers_iff hf _ _).mp hxin x (by simp)
  have hxa : x ∉ a.compartments := fun hx =>
    (covers_false_iff hf _ _).mp hxout (fun c hc => by rw [List.mem_singleton.mp hc]; exact hx)
  have hya : y ∈ a.compartments := (covers_iff hf _ _).mp hyin y (by simp)
  have hyb : y ∉ b.compartments := fun hy =>
    (covers_false_iff hf _ _).mp hyout (fun c hc => by rw [List.mem_singleton.mp hc]; exact hy)
  constructor
  · exact (dom_false_iff hf a b m n ha hb).mpr fun h => hxa (h.2 x hxb)
  · exact (dom_false_iff hf b a n m hb ha).mpr fun h => hyb (h.2 y hya)

/-! ## The lattice laws (INV-QD-023) -/

theorem join_upper_bound (hf : ExtFindSpec) (hl : ExtFilterSpec) (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n) :
    ∃ j : Record_SecLabel, run (joinLabel a b) = some (.ok j)
      ∧ run (labelDominates j a) = some (.ok true)
      ∧ run (labelDominates j b) = some (.ok true) := by
  refine ⟨_, joinLabel_run hf hl a b m n ha hb, ?_⟩
  by_cases h : n ≤ m
  · have hj : (if n ≤ m then a.level else b.level) = .int m := by simp [h, ha]
    constructor
    · refine (dom_iff hf _ a m m hj ha).mpr ⟨Int.le_refl m, fun c hc => ?_⟩
      exact List.mem_append.mpr (Or.inl hc)
    · refine (dom_iff hf _ b m n hj hb).mpr ⟨h, fun c hc => ?_⟩
      by_cases hca : c ∈ a.compartments
      · exact List.mem_append.mpr (Or.inl hca)
      · exact List.mem_append.mpr (Or.inr (List.mem_filter.mpr ⟨hc, by simpa using hca⟩))
  · have h' : m ≤ n := Int.le_of_lt (Int.not_le.mp h)
    have hj : (if n ≤ m then a.level else b.level) = .int n := by simp [h, hb]
    constructor
    · refine (dom_iff hf _ a n m hj ha).mpr ⟨h', fun c hc => ?_⟩
      exact List.mem_append.mpr (Or.inl hc)
    · refine (dom_iff hf _ b n n hj hb).mpr ⟨Int.le_refl n, fun c hc => ?_⟩
      by_cases hca : c ∈ a.compartments
      · exact List.mem_append.mpr (Or.inl hca)
      · exact List.mem_append.mpr (Or.inr (List.mem_filter.mpr ⟨hc, by simpa using hca⟩))

theorem meet_lower_bound (hf : ExtFindSpec) (hl : ExtFilterSpec) (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n) :
    ∃ g : Record_SecLabel, run (meetLabel (ε := TslValue) a b) = some (.ok g)
      ∧ run (labelDominates a g) = some (.ok true)
      ∧ run (labelDominates b g) = some (.ok true) := by
  refine ⟨_, meetLabel_run hf hl a b m n ha hb, ?_⟩
  by_cases h : n ≤ m
  · have hg : (if n ≤ m then b.level else a.level) = .int n := by simp [h, hb]
    constructor
    · exact (dom_iff hf a _ m n ha hg).mpr ⟨h, fun c hc => (List.mem_filter.mp hc).1⟩
    · exact (dom_iff hf b _ n n hb hg).mpr ⟨Int.le_refl n, fun c hc => by
        simpa using (List.mem_filter.mp hc).2⟩
  · have h' : m ≤ n := Int.le_of_lt (Int.not_le.mp h)
    have hg : (if n ≤ m then b.level else a.level) = .int m := by simp [h, ha]
    constructor
    · exact (dom_iff hf a _ m m ha hg).mpr ⟨Int.le_refl m, fun c hc => (List.mem_filter.mp hc).1⟩
    · exact (dom_iff hf b _ n m hb hg).mpr ⟨h', fun c hc => by
        simpa using (List.mem_filter.mp hc).2⟩

theorem join_meet_absorption (hf : ExtFindSpec) (hl : ExtFilterSpec) (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n) :
    ∃ g j : Record_SecLabel, run (meetLabel (ε := TslValue) a b) = some (.ok g)
      ∧ run (joinLabel a g) = some (.ok j)
      ∧ run (labelDominates j a) = some (.ok true)
      ∧ run (labelDominates a j) = some (.ok true) := by
  have key : ∀ (k : Int) (g : Record_SecLabel), g.level = .int k → k ≤ m →
      (∀ c ∈ g.compartments, c ∈ a.compartments) →
      ∃ j : Record_SecLabel, run (joinLabel a g) = some (.ok j)
        ∧ run (labelDominates j a) = some (.ok true)
        ∧ run (labelDominates a j) = some (.ok true) := by
    intro k g hg hkm hsub
    refine ⟨_, joinLabel_run hf hl a g m k ha hg, ?_⟩
    have hj : (if k ≤ m then a.level else g.level) = .int m := by simp [hkm, ha]
    constructor
    · exact (dom_iff hf _ a m m hj ha).mpr ⟨Int.le_refl m, fun c hc =>
        List.mem_append.mpr (Or.inl hc)⟩
    · refine (dom_iff hf a _ m m ha hj).mpr ⟨Int.le_refl m, fun c hc => ?_⟩
      rcases List.mem_append.mp hc with h | h
      · exact h
      · exact hsub c (List.mem_filter.mp h).1
  by_cases h : n ≤ m
  · have hg : (if n ≤ m then b.level else a.level) = .int n := by simp [h, hb]
    obtain ⟨j, hj1, hj2, hj3⟩ := key n ({ level := if n ≤ m then b.level else a.level, compartments := a.compartments.filter (fun c => decide (c ∈ b.compartments)) } : Record_SecLabel) hg h
      (fun c hc => (List.mem_filter.mp hc).1)
    exact ⟨_, j, meetLabel_run hf hl a b m n ha hb, hj1, hj2, hj3⟩
  · have hg : (if n ≤ m then b.level else a.level) = .int m := by simp [h, ha]
    obtain ⟨j, hj1, hj2, hj3⟩ := key m ({ level := if n ≤ m then b.level else a.level, compartments := a.compartments.filter (fun c => decide (c ∈ b.compartments)) } : Record_SecLabel) hg (Int.le_refl m)
      (fun c hc => (List.mem_filter.mp hc).1)
    exact ⟨_, j, meetLabel_run hf hl a b m n ha hb, hj1, hj2, hj3⟩

/-! ## The under-classification hazard (INV-QD-023's security reason) -/

/-- PROOF-LOCAL model of the natural WRONG join (higher level, carry ITS
compartments), NOT an emitted function: the corpus has no such definition. -/
def mistakenJoin (a b : Record_SecLabel) (m n : Int) : Record_SecLabel :=
  { level := if n ≤ m then a.level else b.level, compartments := b.compartments }

theorem under_classifies_hazard (hf : ExtFindSpec) (hl : ExtFilterSpec) (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n) :
    ∃ j : Record_SecLabel, run (joinLabel a b) = some (.ok j)
      ∧ run (labelDominates j (mistakenJoin a b m n)) = some (.ok true) := by
  refine ⟨_, joinLabel_run hf hl a b m n ha hb, ?_⟩
  by_cases h : n ≤ m
  · have hj : (if n ≤ m then a.level else b.level) = .int m := by simp [h, ha]
    exact (dom_iff hf _ (mistakenJoin a b m n) m m hj (by simp [mistakenJoin, hj])).mpr
      ⟨Int.le_refl m, fun c hc => by
        by_cases hca : c ∈ a.compartments
        · exact List.mem_append.mpr (Or.inl hca)
        · exact List.mem_append.mpr (Or.inr (List.mem_filter.mpr ⟨hc, by simpa using hca⟩))⟩
  · have hj : (if n ≤ m then a.level else b.level) = .int n := by simp [h, hb]
    exact (dom_iff hf _ (mistakenJoin a b m n) n n hj (by simp [mistakenJoin, hj])).mpr
      ⟨Int.le_refl n, fun c hc => by
        by_cases hca : c ∈ a.compartments
        · exact List.mem_append.mpr (Or.inl hca)
        · exact List.mem_append.mpr (Or.inr (List.mem_filter.mpr ⟨hc, by simpa using hca⟩))⟩

def witnessA : Record_SecLabel := { level := .int 2, compartments := [JsString.ofUtf16 "A"] }
def witnessB : Record_SecLabel := { level := .int 1, compartments := [JsString.ofUtf16 "B"] }

theorem mistaken_is_strict_witness (hf : ExtFindSpec) (hl : ExtFilterSpec) :
    ∃ j : Record_SecLabel, run (joinLabel witnessA witnessB) = some (.ok j)
      ∧ run (labelDominates j (mistakenJoin witnessA witnessB 2 1)) = some (.ok true)
      ∧ run (labelDominates (mistakenJoin witnessA witnessB 2 1) j) = some (.ok false) := by
  have hla : witnessA.level = .int 2 := rfl
  have hlb : witnessB.level = .int 1 := rfl
  have hj : (if (1 : Int) ≤ 2 then witnessA.level else witnessB.level) = .int 2 := by
    simp [hla]
  refine ⟨_, joinLabel_run hf hl witnessA witnessB 2 1 hla hlb, ?_, ?_⟩
  · exact (under_classifies_hazard hf hl witnessA witnessB 2 1 hla hlb).elim fun j hj =>
      by
        have := Option.some.inj (hj.1.symm.trans (joinLabel_run hf hl witnessA witnessB 2 1 hla hlb))
        rw [Except.ok.inj this] at hj; exact hj.2
  · have hm : (mistakenJoin witnessA witnessB 2 1).level = .int 2 := by
      simp [mistakenJoin, hla]
    refine (dom_false_iff hf (mistakenJoin witnessA witnessB 2 1)
      ({ level := if (1 : Int) ≤ 2 then witnessA.level else witnessB.level,
         compartments := witnessA.compartments ++
           witnessB.compartments.filter (fun c => decide (c ∉ witnessA.compartments)) }
        : Record_SecLabel) 2 2 hm hj).mpr ?_
    simp only [mistakenJoin, witnessA, witnessB]
    decide

/-! ## Concrete labels -/

def secretCrypto : Record_SecLabel :=
  { level := .int 2, compartments := [JsString.ofUtf16 "CRYPTO"] }
def secretBio : Record_SecLabel :=
  { level := .int 2, compartments := [JsString.ofUtf16 "BIO"] }

theorem qadi_example_denies_both (hf : ExtFindSpec) :
    run (labelDominates secretCrypto secretBio) = some (.ok false)
      ∧ run (labelDominates secretBio secretCrypto) = some (.ok false) := by
  constructor
  · exact (dom_false_iff hf _ _ 2 2 rfl rfl).mpr (by simp only [secretCrypto, secretBio]; decide)
  · exact (dom_false_iff hf _ _ 2 2 rfl rfl).mpr (by simp only [secretCrypto, secretBio]; decide)

/-- The level-only comparison, built from the SAME emitted numeric primitive
the corpus uses for levels (`JsNum.ge`). -/
def scalarDominates (a b : Record_SecLabel) : JsResult TslValue Bool :=
  JsNum.ge a.level b.level

theorem scalar_defect_allows_incomparable (hf : ExtFindSpec) :
    run (labelDominates secretCrypto secretBio) = some (.ok false)
      ∧ run (scalarDominates secretCrypto secretBio) = some (.ok true) :=
  ⟨(qadi_example_denies_both hf).1, rfl⟩

theorem label_dominates_reflexive_concrete (hf : ExtFindSpec) :
    run (labelDominates secretCrypto secretCrypto) = some (.ok true)
      ∧ run (labelDominates secretBio secretBio) = some (.ok true) :=
  ⟨label_dominates_reflexive hf _ 2 rfl, label_dominates_reflexive hf _ 2 rfl⟩

/-! ## What the Nat model hid: non-integer levels -/

theorem nan_level_not_dominates_self (cs : List JsString) :
    run (labelDominates ({ level := .nan, compartments := cs } : Record_SecLabel)
      { level := .nan, compartments := cs }) = some (.ok false) := by
  simp [labelDominates, compareLabels, JsNum.ge, JsNum.le]
  have hne : ¬ (ordIncomparable = ordEqual) := by decide
  simp [hne]

theorem frac_level_faults (cs : List JsString) :
    run (labelDominates ({ level := .frac, compartments := cs } : Record_SecLabel)
      { level := .frac, compartments := cs }) = some (.error (.model .nonIntegral)) := by
  simp [labelDominates, compareLabels, JsNum.ge, JsNum.le]

#print axioms covers_run
#print axioms compareLabels_run
#print axioms labelDominates_run
#print axioms joinLabel_run
#print axioms meetLabel_run
#print axioms incomparable_denies_both_ways
#print axioms label_dominates_transitive
#print axioms join_upper_bound
#print axioms meet_lower_bound
#print axioms join_meet_absorption
#print axioms under_classifies_hazard
#print axioms mistaken_is_strict_witness
#print axioms qadi_example_denies_both
#print axioms nan_level_not_dominates_self
#print axioms frac_level_faults

end TsLeanProofs.LabelLattice
