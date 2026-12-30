import TsLean
import TsLeanCorpus.Apps.LabelLattice

/-!
# LabelLattice — proofs about the GENERATED corpus (T-P2-11a)

Every theorem below is stated over the emitted definitions in
`lean/TsLeanCorpus/Apps/LabelLattice.lean` (`covers`, `compareLabels`,
`joinLabel`, `labelDominates`, `meetLabel`) through `run`, the JsResult
observer. Nothing here re-derives the legacy `EL.LabelLattice` model.

## Hypotheses

None (T-P2-22).  The emitted `find` and `filter` calls are the monadic facade
`TsLean.Array.findM` / `TsLean.Array.filterM`; before T-P2-22 they were opaque
`ReadonlyArray` `find` and `filter` externals and every theorem took the
hypotheses `ExtFindSpec` / `ExtFilterSpec` (`hf` / `hl`) that identified them
with the facade.  Those hypotheses are gone: the identification is now the
definition.  The emitted functions no longer throw, so they are generic in the
fault type `ε` and the theorems are stated for every `ε` (the old statements
were the instance `ε := TslValue`).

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

variable {ε : Type}

theorem find_none_iff (o : List JsString) (c : JsString) :
    (o.find? (fun x => x == c)) = none ↔ c ∉ o := by
  simp [List.find?_eq_none]
  constructor
  · intro h hc; exact h c hc rfl
  · intro h x hx hxc; exact h (hxc ▸ hx)

theorem covers_run (o i : List JsString) :
    run (covers (ε := ε) o i) = some (.ok (decide (∀ c ∈ i, c ∈ o))) := by
  have hin : ∀ c : JsString,
      run (do
        let f ← TsLean.Array.findM (ε := ε) (fun x => (pure (x == c) : JsResult ε Bool)) o
        pure f.isNone : JsResult ε Bool) = some (.ok ((o.find? (fun x => x == c)).isNone)) := by
    intro c
    simp only [run_bind, TsLean.Array.findM_pure_total _ (fun x => x == c) (fun x => run_pure _) o]
    rfl
  unfold covers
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

theorem compareLabels_run (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) :
    run (compareLabels (ε := ε) a b) = some (.ok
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
  have h1 : covers (ε := ε) a.compartments b.compartments
      = pure (decide (∀ c ∈ b.compartments, c ∈ a.compartments)) := covers_run _ _
  have h2 : covers (ε := ε) b.compartments a.compartments
      = pure (decide (∀ c ∈ a.compartments, c ∈ b.compartments)) := covers_run _ _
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

theorem labelDominates_run (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) :
    run (labelDominates (ε := ε) a b) = some (.ok
      (decide (n ≤ m) && decide (∀ c ∈ b.compartments, c ∈ a.compartments))) := by
  have hc : compareLabels (ε := ε) a b = pure _ := compareLabels_run a b m n ha hb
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

theorem joinLabel_run (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) :
    run (joinLabel (ε := ε) a b) = some (.ok
      ({ level := if n ≤ m then a.level else b.level,
         compartments := a.compartments ++ b.compartments.filter (fun c => decide (c ∉ a.compartments)) }
        : Record_SecLabel)) := by
  have hp : ∀ c : JsString,
      run (do
        let f ← TsLean.Array.findM (ε := ε) (fun x => (pure (x == c) : JsResult ε Bool)) a.compartments
        pure f.isNone : JsResult ε Bool) = some (.ok (decide (c ∉ a.compartments))) := by
    intro c
    simp only [run_bind, TsLean.Array.findM_pure_total _ (fun x => x == c) (fun x => run_pure _) a.compartments]
    simp only [Option.bind_some, run_pure, find_isNone_iff]
  unfold joinLabel
  rw [ha, hb]
  simp only [ge_int, pure_bind]
  rw [run_bind, TsLean.Array.filterM_pure_total _ (fun c => decide (c ∉ a.compartments)) hp b.compartments]
  simp only [Option.bind_some, run_pure]
  by_cases h : n ≤ m <;> simp [h]

theorem meetLabel_run (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n) :
    run (meetLabel (ε := ε) a b) = some (.ok
      ({ level := if n ≤ m then b.level else a.level,
         compartments := a.compartments.filter (fun c => decide (c ∈ b.compartments)) }
        : Record_SecLabel)) := by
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
  simp only [ge_int, pure_bind]
  rw [run_bind, TsLean.Array.filterM_pure_total _ (fun c => decide (c ∈ b.compartments)) hp a.compartments]
  simp only [Option.bind_some, run_pure]
  by_cases h : n ≤ m <;> simp [h]

/-! ## Semantic characterisations -/

theorem covers_iff (o i : List JsString) :
    run (covers (ε := ε) o i) = some (.ok true) ↔ ∀ c ∈ i, c ∈ o := by
  rw [covers_run]; simp

theorem covers_false_iff (o i : List JsString) :
    run (covers (ε := ε) o i) = some (.ok false) ↔ ¬ ∀ c ∈ i, c ∈ o := by
  rw [covers_run]; simp

theorem dom_iff (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) :
    run (labelDominates (ε := ε) a b) = some (.ok true)
      ↔ n ≤ m ∧ ∀ c ∈ b.compartments, c ∈ a.compartments := by
  rw [labelDominates_run a b m n ha hb]; simp

theorem dom_false_iff (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) :
    run (labelDominates (ε := ε) a b) = some (.ok false)
      ↔ ¬ (n ≤ m ∧ ∀ c ∈ b.compartments, c ∈ a.compartments) := by
  rw [labelDominates_run a b m n ha hb]; simp

/-! ## The membership web (legacy `find?` lemmas), over the external `find` -/

theorem find_run (l : List JsString) (c : JsString) :
    run (TsLean.Array.findM (ε := ε) (fun o => pure (o == c)) l) = some (.ok (l.find? (fun x => x == c))) := by
  exact TsLean.Array.findM_pure_total _ (fun x => x == c) (fun x => run_pure _) l

theorem find_self_some (l : List JsString) (c : JsString) (h : c ∈ l) :
    run (TsLean.Array.findM (ε := ε) (fun o => pure (o == c)) l) = some (.ok (some c)) := by
  rw [find_run]
  cases hfnd : l.find? (fun x => x == c) with
  | none => exact absurd h ((find_none_iff l c).mp hfnd)
  | some z =>
    have hz := List.find?_some hfnd
    have : z = c := by simpa using hz
    rw [this]

theorem find_eq_none_of_not_mem (l : List JsString) (c : JsString) (h : c ∉ l) :
    run (TsLean.Array.findM (ε := ε) (fun o => pure (o == c)) l) = some (.ok none) := by
  rw [find_run, (find_none_iff l c).mpr h]

theorem mem_of_find_ne_none {l : List JsString} {c : JsString}
    {r : Option JsString}
    (hrun : run (TsLean.Array.findM (ε := ε) (fun o => pure (o == c)) l) = some (.ok r))
    (h : r ≠ none) : c ∈ l := by
  rw [find_run] at hrun
  have hr : l.find? (fun x => x == c) = r := by
    have := Option.some.inj hrun
    exact (Except.ok.inj this)
  by_cases hc : c ∈ l
  · exact hc
  · exact absurd (hr ▸ (find_none_iff l c).mpr hc) h

theorem find_self_of_covers (a b : List JsString)
    (h : run (covers (ε := ε) a b) = some (.ok true)) :
    ∀ c ∈ b, run (TsLean.Array.findM (ε := ε) (fun o => pure (o == c)) a) = some (.ok (some c)) :=
  fun c hc => find_self_some a c ((covers_iff a b).mp h c hc)

theorem covers_refl (l : List JsString) :
    run (covers (ε := ε) l l) = some (.ok true) :=
  (covers_iff l l).mpr (fun _ hc => hc)

theorem covers_trans (a b c : List JsString)
    (hab : run (covers (ε := ε) a b) = some (.ok true)) (hbc : run (covers (ε := ε) b c) = some (.ok true)) :
    run (covers (ε := ε) a c) = some (.ok true) :=
  (covers_iff a c).mpr fun d hd =>
    (covers_iff a b).mp hab d ((covers_iff b c).mp hbc d hd)

theorem covers_single_true (a : List JsString) (x : JsString)
    (h : run (TsLean.Array.findM (ε := ε) (fun o => pure (o == x)) a) = some (.ok (some x))) :
    run (covers (ε := ε) a [x]) = some (.ok true) := by
  have hx : x ∈ a := mem_of_find_ne_none h (by simp)
  exact (covers_iff a [x]).mpr fun c hc => by
    rw [List.mem_singleton.mp hc]; exact hx

theorem covers_filter_self (a : List JsString) (p : JsString → Bool) :
    run (covers (ε := ε) a (a.filter p)) = some (.ok true) :=
  (covers_iff a _).mpr fun _ hc => (List.mem_filter.mp hc).1

theorem covers_append_left (a b : List JsString) :
    run (covers (ε := ε) (a ++ b) a) = some (.ok true) :=
  (covers_iff _ a).mpr fun _ hc => List.mem_append.mpr (Or.inl hc)

theorem covers_union_right (a b : List JsString) :
    run (covers (ε := ε) (a ++ b.filter (fun c => decide (c ∉ a))) b) = some (.ok true) := by
  refine (covers_iff _ b).mpr fun c hc => List.mem_append.mpr ?_
  by_cases hca : c ∈ a
  · exact Or.inl hca
  · exact Or.inr (List.mem_filter.mpr ⟨hc, by simpa using hca⟩)

theorem covers_filter_of (a b : List JsString) :
    run (covers (ε := ε) b (a.filter (fun c => decide (c ∈ b)))) = some (.ok true) :=
  (covers_iff b _).mpr fun _ hc => by simpa using (List.mem_filter.mp hc).2

/-! ## The order on labels -/

theorem label_dominates_of (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) (hlev : n ≤ m)
    (hcov : run (covers (ε := ε) a.compartments b.compartments) = some (.ok true)) :
    run (labelDominates (ε := ε) a b) = some (.ok true) :=
  (dom_iff a b m n ha hb).mpr ⟨hlev, (covers_iff _ _).mp hcov⟩

theorem covers_of_labelDominates (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n)
    (h : run (labelDominates (ε := ε) a b) = some (.ok true)) :
    run (covers (ε := ε) a.compartments b.compartments) = some (.ok true) ∧ n ≤ m :=
  let h' := (dom_iff a b m n ha hb).mp h
  ⟨(covers_iff _ _).mpr h'.2, h'.1⟩

theorem label_dominates_reflexive (a : Record_SecLabel) (m : Int)
    (ha : a.level = .int m) :
    run (labelDominates (ε := ε) a a) = some (.ok true) :=
  (dom_iff a a m m ha ha).mpr ⟨Int.le_refl m, fun _ hc => hc⟩

theorem equal_labels_dominates_both (a b : Record_SecLabel) (m : Int)
    (ha : a.level = .int m) (hlev : a.level = b.level)
    (hcomp : a.compartments = b.compartments) :
    run (labelDominates (ε := ε) a b) = some (.ok true) ∧ run (labelDominates (ε := ε) b a) = some (.ok true) := by
  have hb : b.level = .int m := hlev ▸ ha
  constructor
  · exact (dom_iff a b m m ha hb).mpr ⟨Int.le_refl m, fun c hc => hcomp ▸ hc⟩
  · exact (dom_iff b a m m hb ha).mpr ⟨Int.le_refl m, fun c hc => hcomp ▸ hc⟩

theorem label_dominates_transitive (a b c : Record_SecLabel) (ma mb mc : Int)
    (ha : a.level = .int ma) (hb : b.level = .int mb) (hc : c.level = .int mc)
    (hab : run (labelDominates (ε := ε) a b) = some (.ok true))
    (hbc : run (labelDominates (ε := ε) b c) = some (.ok true)) :
    run (labelDominates (ε := ε) a c) = some (.ok true) := by
  obtain ⟨h1, h2⟩ := (dom_iff a b ma mb ha hb).mp hab
  obtain ⟨h3, h4⟩ := (dom_iff b c mb mc hb hc).mp hbc
  exact (dom_iff a c ma mc ha hc).mpr ⟨Int.le_trans h3 h1, fun d hd => h2 d (h4 d hd)⟩

theorem mutual_dominance_forces_equal_level (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n)
    (hab : run (labelDominates (ε := ε) a b) = some (.ok true))
    (hba : run (labelDominates (ε := ε) b a) = some (.ok true)) :
    a.level = b.level := by
  have h1 := ((dom_iff a b m n ha hb).mp hab).1
  have h2 := ((dom_iff b a n m hb ha).mp hba).1
  rw [ha, hb, Int.le_antisymm h2 h1]

theorem mutual_dominance_forces_mutual_covers (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n)
    (hab : run (labelDominates (ε := ε) a b) = some (.ok true))
    (hba : run (labelDominates (ε := ε) b a) = some (.ok true)) :
    run (covers (ε := ε) a.compartments b.compartments) = some (.ok true)
      ∧ run (covers (ε := ε) b.compartments a.compartments) = some (.ok true) :=
  ⟨(covers_of_labelDominates a b m n ha hb hab).1,
   (covers_of_labelDominates b a n m hb ha hba).1⟩

theorem incomparable_denies_both_ways (a b : Record_SecLabel) (m n : Int)
    (ha : a.level = .int m) (hb : b.level = .int n) (x y : JsString)
    (hxin : run (covers (ε := ε) b.compartments [x]) = some (.ok true))
    (hxout : run (covers (ε := ε) a.compartments [x]) = some (.ok false))
    (hyin : run (covers (ε := ε) a.compartments [y]) = some (.ok true))
    (hyout : run (covers (ε := ε) b.compartments [y]) = some (.ok false)) :
    run (labelDominates (ε := ε) a b) = some (.ok false) ∧ run (labelDominates (ε := ε) b a) = some (.ok false) := by
  have hxb : x ∈ b.compartments := (covers_iff _ _).mp hxin x (by simp)
  have hxa : x ∉ a.compartments := fun hx =>
    (covers_false_iff _ _).mp hxout (fun c hc => by rw [List.mem_singleton.mp hc]; exact hx)
  have hya : y ∈ a.compartments := (covers_iff _ _).mp hyin y (by simp)
  have hyb : y ∉ b.compartments := fun hy =>
    (covers_false_iff _ _).mp hyout (fun c hc => by rw [List.mem_singleton.mp hc]; exact hy)
  constructor
  · exact (dom_false_iff a b m n ha hb).mpr fun h => hxa (h.2 x hxb)
  · exact (dom_false_iff b a n m hb ha).mpr fun h => hyb (h.2 y hya)

/-! ## The lattice laws (INV-QD-023) -/

theorem join_upper_bound (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n) :
    ∃ j : Record_SecLabel, run (joinLabel (ε := ε) a b) = some (.ok j)
      ∧ run (labelDominates (ε := ε) j a) = some (.ok true)
      ∧ run (labelDominates (ε := ε) j b) = some (.ok true) := by
  refine ⟨_, joinLabel_run a b m n ha hb, ?_⟩
  by_cases h : n ≤ m
  · have hj : (if n ≤ m then a.level else b.level) = .int m := by simp [h, ha]
    constructor
    · refine (dom_iff _ a m m hj ha).mpr ⟨Int.le_refl m, fun c hc => ?_⟩
      exact List.mem_append.mpr (Or.inl hc)
    · refine (dom_iff _ b m n hj hb).mpr ⟨h, fun c hc => ?_⟩
      by_cases hca : c ∈ a.compartments
      · exact List.mem_append.mpr (Or.inl hca)
      · exact List.mem_append.mpr (Or.inr (List.mem_filter.mpr ⟨hc, by simpa using hca⟩))
  · have h' : m ≤ n := Int.le_of_lt (Int.not_le.mp h)
    have hj : (if n ≤ m then a.level else b.level) = .int n := by simp [h, hb]
    constructor
    · refine (dom_iff _ a n m hj ha).mpr ⟨h', fun c hc => ?_⟩
      exact List.mem_append.mpr (Or.inl hc)
    · refine (dom_iff _ b n n hj hb).mpr ⟨Int.le_refl n, fun c hc => ?_⟩
      by_cases hca : c ∈ a.compartments
      · exact List.mem_append.mpr (Or.inl hca)
      · exact List.mem_append.mpr (Or.inr (List.mem_filter.mpr ⟨hc, by simpa using hca⟩))

theorem meet_lower_bound (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n) :
    ∃ g : Record_SecLabel, run (meetLabel (ε := ε) a b) = some (.ok g)
      ∧ run (labelDominates (ε := ε) a g) = some (.ok true)
      ∧ run (labelDominates (ε := ε) b g) = some (.ok true) := by
  refine ⟨_, meetLabel_run a b m n ha hb, ?_⟩
  by_cases h : n ≤ m
  · have hg : (if n ≤ m then b.level else a.level) = .int n := by simp [h, hb]
    constructor
    · exact (dom_iff a _ m n ha hg).mpr ⟨h, fun c hc => (List.mem_filter.mp hc).1⟩
    · exact (dom_iff b _ n n hb hg).mpr ⟨Int.le_refl n, fun c hc => by
        simpa using (List.mem_filter.mp hc).2⟩
  · have h' : m ≤ n := Int.le_of_lt (Int.not_le.mp h)
    have hg : (if n ≤ m then b.level else a.level) = .int m := by simp [h, ha]
    constructor
    · exact (dom_iff a _ m m ha hg).mpr ⟨Int.le_refl m, fun c hc => (List.mem_filter.mp hc).1⟩
    · exact (dom_iff b _ n m hb hg).mpr ⟨h', fun c hc => by
        simpa using (List.mem_filter.mp hc).2⟩

theorem join_meet_absorption (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n) :
    ∃ g j : Record_SecLabel, run (meetLabel (ε := ε) a b) = some (.ok g)
      ∧ run (joinLabel (ε := ε) a g) = some (.ok j)
      ∧ run (labelDominates (ε := ε) j a) = some (.ok true)
      ∧ run (labelDominates (ε := ε) a j) = some (.ok true) := by
  have key : ∀ (k : Int) (g : Record_SecLabel), g.level = .int k → k ≤ m →
      (∀ c ∈ g.compartments, c ∈ a.compartments) →
      ∃ j : Record_SecLabel, run (joinLabel (ε := ε) a g) = some (.ok j)
        ∧ run (labelDominates (ε := ε) j a) = some (.ok true)
        ∧ run (labelDominates (ε := ε) a j) = some (.ok true) := by
    intro k g hg hkm hsub
    refine ⟨_, joinLabel_run a g m k ha hg, ?_⟩
    have hj : (if k ≤ m then a.level else g.level) = .int m := by simp [hkm, ha]
    constructor
    · exact (dom_iff _ a m m hj ha).mpr ⟨Int.le_refl m, fun c hc =>
        List.mem_append.mpr (Or.inl hc)⟩
    · refine (dom_iff a _ m m ha hj).mpr ⟨Int.le_refl m, fun c hc => ?_⟩
      rcases List.mem_append.mp hc with h | h
      · exact h
      · exact hsub c (List.mem_filter.mp h).1
  by_cases h : n ≤ m
  · have hg : (if n ≤ m then b.level else a.level) = .int n := by simp [h, hb]
    obtain ⟨j, hj1, hj2, hj3⟩ := key n ({ level := if n ≤ m then b.level else a.level, compartments := a.compartments.filter (fun c => decide (c ∈ b.compartments)) } : Record_SecLabel) hg h
      (fun c hc => (List.mem_filter.mp hc).1)
    exact ⟨_, j, meetLabel_run a b m n ha hb, hj1, hj2, hj3⟩
  · have hg : (if n ≤ m then b.level else a.level) = .int m := by simp [h, ha]
    obtain ⟨j, hj1, hj2, hj3⟩ := key m ({ level := if n ≤ m then b.level else a.level, compartments := a.compartments.filter (fun c => decide (c ∈ b.compartments)) } : Record_SecLabel) hg (Int.le_refl m)
      (fun c hc => (List.mem_filter.mp hc).1)
    exact ⟨_, j, meetLabel_run a b m n ha hb, hj1, hj2, hj3⟩

/-! ## The under-classification hazard (INV-QD-023's security reason) -/

/-- PROOF-LOCAL model of the natural WRONG join (higher level, carry ITS
compartments), NOT an emitted function: the corpus has no such definition. -/
def mistakenJoin (a b : Record_SecLabel) (m n : Int) : Record_SecLabel :=
  { level := if n ≤ m then a.level else b.level, compartments := b.compartments }

theorem under_classifies_hazard (a b : Record_SecLabel)
    (m n : Int) (ha : a.level = .int m) (hb : b.level = .int n) :
    ∃ j : Record_SecLabel, run (joinLabel (ε := ε) a b) = some (.ok j)
      ∧ run (labelDominates (ε := ε) j (mistakenJoin a b m n)) = some (.ok true) := by
  refine ⟨_, joinLabel_run a b m n ha hb, ?_⟩
  by_cases h : n ≤ m
  · have hj : (if n ≤ m then a.level else b.level) = .int m := by simp [h, ha]
    exact (dom_iff _ (mistakenJoin a b m n) m m hj (by simp [mistakenJoin, hj])).mpr
      ⟨Int.le_refl m, fun c hc => by
        by_cases hca : c ∈ a.compartments
        · exact List.mem_append.mpr (Or.inl hca)
        · exact List.mem_append.mpr (Or.inr (List.mem_filter.mpr ⟨hc, by simpa using hca⟩))⟩
  · have hj : (if n ≤ m then a.level else b.level) = .int n := by simp [h, hb]
    exact (dom_iff _ (mistakenJoin a b m n) n n hj (by simp [mistakenJoin, hj])).mpr
      ⟨Int.le_refl n, fun c hc => by
        by_cases hca : c ∈ a.compartments
        · exact List.mem_append.mpr (Or.inl hca)
        · exact List.mem_append.mpr (Or.inr (List.mem_filter.mpr ⟨hc, by simpa using hca⟩))⟩

def witnessA : Record_SecLabel := { level := .int 2, compartments := [JsString.ofUtf16 "A"] }
def witnessB : Record_SecLabel := { level := .int 1, compartments := [JsString.ofUtf16 "B"] }

theorem mistaken_is_strict_witness :
    ∃ j : Record_SecLabel, run (joinLabel (ε := ε) witnessA witnessB) = some (.ok j)
      ∧ run (labelDominates (ε := ε) j (mistakenJoin witnessA witnessB 2 1)) = some (.ok true)
      ∧ run (labelDominates (ε := ε) (mistakenJoin witnessA witnessB 2 1) j) = some (.ok false) := by
  have hla : witnessA.level = .int 2 := rfl
  have hlb : witnessB.level = .int 1 := rfl
  have hj : (if (1 : Int) ≤ 2 then witnessA.level else witnessB.level) = .int 2 := by
    simp [hla]
  refine ⟨_, joinLabel_run (ε := ε) witnessA witnessB 2 1 hla hlb, ?_, ?_⟩
  · exact (under_classifies_hazard (ε := ε) witnessA witnessB 2 1 hla hlb).elim fun j hj =>
      by
        have := Option.some.inj (hj.1.symm.trans (joinLabel_run (ε := ε) witnessA witnessB 2 1 hla hlb))
        rw [Except.ok.inj this] at hj; exact hj.2
  · have hm : (mistakenJoin witnessA witnessB 2 1).level = .int 2 := by
      simp [mistakenJoin, hla]
    refine (dom_false_iff (mistakenJoin witnessA witnessB 2 1)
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

theorem qadi_example_denies_both :
    run (labelDominates (ε := ε) secretCrypto secretBio) = some (.ok false)
      ∧ run (labelDominates (ε := ε) secretBio secretCrypto) = some (.ok false) := by
  constructor
  · exact (dom_false_iff _ _ 2 2 rfl rfl).mpr (by simp only [secretCrypto, secretBio]; decide)
  · exact (dom_false_iff _ _ 2 2 rfl rfl).mpr (by simp only [secretCrypto, secretBio]; decide)

/-- The level-only comparison, built from the SAME emitted numeric primitive
the corpus uses for levels (`JsNum.ge`). -/
def scalarDominates (a b : Record_SecLabel) : JsResult ε Bool :=
  JsNum.ge a.level b.level

theorem scalar_defect_allows_incomparable :
    run (labelDominates (ε := ε) secretCrypto secretBio) = some (.ok false)
      ∧ run (scalarDominates (ε := ε) secretCrypto secretBio) = some (.ok true) :=
  ⟨(qadi_example_denies_both).1, rfl⟩

theorem label_dominates_reflexive_concrete :
    run (labelDominates (ε := ε) secretCrypto secretCrypto) = some (.ok true)
      ∧ run (labelDominates (ε := ε) secretBio secretBio) = some (.ok true) :=
  ⟨label_dominates_reflexive _ 2 rfl, label_dominates_reflexive _ 2 rfl⟩

/-! ## What the Nat model hid: non-integer levels -/

theorem nan_level_not_dominates_self (cs : List JsString) :
    run (labelDominates (ε := ε) ({ level := .nan, compartments := cs } : Record_SecLabel)
      { level := .nan, compartments := cs }) = some (.ok false) := by
  simp [labelDominates, compareLabels, JsNum.ge, JsNum.le]
  have hne : ¬ (ordIncomparable = ordEqual) := by decide
  simp [hne]

theorem frac_level_faults (cs : List JsString) :
    run (labelDominates (ε := ε) ({ level := (.frac .oneHalf), compartments := cs } : Record_SecLabel)
      { level := (.frac .oneHalf), compartments := cs }) = some (.error (.model .nonIntegral)) := by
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
