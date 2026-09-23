/-!
# LabelLattice — proof obligations for the qadi security-label lattice (INV-QD-015)

Hand-authored proofs over the GENERATED model in `fixtures/golden/label-lattice.lean`.
Checked unit = Generated ++ this file — see `effect-lean check`.

INV-QD-015 (qadi/spec/invariants.md): incomparable labels deny in BOTH
directions — the label order is a partial order, and a scalar (level-only)
comparison is a different relation that allows exactly where dominance denies.

§93.9 strength case: every comparable-pair test passes on a scalar
implementation; `scalar_defect_allows_incomparable` distinguishes them on an
input no comparable-pair test reaches. This is the pilot's
strength-over-testing evidence (DP-P09 candidate).

General symbolic forms (this file, §Symbolic): covers_refl, trans,
incomparable_denies_both_ways over arbitrary labels — built on the Core
find?/none lemmas. Antisymmetry is intentionally not stated: mutual covers
on List-represented sets gives set-equality, not list-equality.
-/

open EL.LabelLattice

/-- The qadi documentation's own pair: same level, disjoint compartments. -/
def secretCrypto : SecLabel := { level := 2, compartments := ["CRYPTO"] }
def secretBio : SecLabel := { level := 2, compartments := ["BIO"] }

/-- INV-QD-015, the qadi example: incomparable labels deny in both directions. -/
theorem qadi_example_denies_both :
    labelDominates secretCrypto secretBio = false
      ∧ labelDominates secretBio secretCrypto = false := by
  unfold labelDominates secretCrypto secretBio compareLabels covers
  decide

/-- A scalar (level-only) dominance admits the incomparable pair — the exact
defect class INV-QD-015 exists to prevent (§93.9 strength case). -/
def scalarDominates (a b : SecLabel) : Bool := a.level >= b.level

theorem scalar_defect_allows_incomparable :
    labelDominates secretCrypto secretBio = false
      ∧ scalarDominates secretCrypto secretBio = true := by
  unfold labelDominates secretCrypto secretBio compareLabels covers scalarDominates
  decide

/-- Reflexivity on the concrete labels: a label dominates itself. -/
theorem label_dominates_reflexive_concrete :
    labelDominates secretCrypto secretCrypto = true
      ∧ labelDominates secretBio secretBio = true := by
  unfold labelDominates secretCrypto secretBio compareLabels covers
  decide


/-- Membership self-finding: an element satisfies its own equality lookup. -/
theorem find_self_some (l : List String) (c : String) (h : c ∈ l) :
    l.find? (fun o => decide (o = c)) = some c := by
  induction l with
  | nil => cases h
  | cons x xs ih =>
    by_cases h2 : x = c
    · subst h2; simp
    · have hmem : c ∈ xs := by
        cases h with
        | head => exact absurd rfl h2
        | tail _ ht => exact ht
      simp [h2]
      exact ih hmem

/-- `covers` is mutual self-finding: every inner element self-finds in
the outer list (inner is a subset of outer). -/
theorem find_self_of_covers (a b : List String) (h : covers a b = true) :
    ∀ c, c ∈ b → a.find? (fun o => decide (o = c)) = some c := by
  intro c hc
  unfold covers at h
  have hq : b.find? (fun e => decide (a.find? (fun o => decide (o = e)) = none)) = none :=
    of_decide_eq_true h
  have hqc : decide (a.find? (fun o => decide (o = c)) = none) = false :=
    EffectLean.forall_false_of_findEq_none b _ hq c hc
  cases hf : a.find? (fun o => decide (o = c)) with
  | none => rw [hf] at hqc; simp at hqc
  | some z =>
    have hz : z = c := by simpa using List.find?_some hf
    rw [hz]

/-- Reflexivity: every compartment list covers itself. -/
theorem covers_refl (l : List String) : covers l l = true := by
  have h : l.find? (fun c => decide (l.find? (fun o => decide (o = c)) = none)) = none := by
    apply EffectLean.findEq_none_of_forall_false
    intro c hc
    simp [find_self_some l c hc]
  unfold covers
  rw [h]
  rfl

/-- Transitivity of the subset test. -/
theorem covers_trans (a b c : List String)
    (hab : covers a b = true) (hbc : covers b c = true) :
    covers a c = true := by
  have h : c.find? (fun d => decide (a.find? (fun o => decide (o = d)) = none)) = none := by
    apply EffectLean.findEq_none_of_forall_false
    intro d hd
    have hbd : b.find? (fun o => decide (o = d)) = some d := find_self_of_covers b c hbc d hd
    have hdb : d ∈ b := List.mem_of_find?_eq_some hbd
    simp [find_self_of_covers a b hab d hdb]
  unfold covers
  rw [h]
  rfl

/-- A self-find in `a` makes the singleton-membership cover true. -/
theorem covers_single_true (a : List String) (x : String)
    (h : a.find? (fun o => decide (o = x)) = some x) :
    covers a [x] = true := by
  unfold covers
  rw [List.find?_cons, h]
  rfl

section Symbolic

/-- **INV-QD-015, symbolic form**: incomparable labels — witnessed by `x`
carried by `b` but not `a`, and `y` carried by `a` but not `b` — deny
dominance in BOTH directions, at any levels. -/
theorem incomparable_denies_both_ways (a b : SecLabel) (x y : String)
    (hxin : covers b.compartments [x] = true)
    (hxout : covers a.compartments [x] = false)
    (hyin : covers a.compartments [y] = true)
    (hyout : covers b.compartments [y] = false) :
    labelDominates a b = false ∧ labelDominates b a = false := by
  have hab : covers a.compartments b.compartments = false := by
    cases hb : covers a.compartments b.compartments with
    | false => rfl
    | true =>
      have hxb : List.find? (fun o => decide (o = x)) b.compartments = some x :=
        find_self_of_covers b.compartments [x] hxin x (List.mem_singleton.mpr rfl)
      have hxa : List.find? (fun o => decide (o = x)) a.compartments = some x :=
        find_self_of_covers a.compartments b.compartments hb x
          (List.mem_of_find?_eq_some hxb)
      rw [← Bool.not_eq_true] at hxout
      exact absurd (covers_single_true a.compartments x hxa) hxout
  have hba : covers b.compartments a.compartments = false := by
    cases hb : covers b.compartments a.compartments with
    | false => rfl
    | true =>
      have hya : List.find? (fun o => decide (o = y)) a.compartments = some y :=
        find_self_of_covers a.compartments [y] hyin y (List.mem_singleton.mpr rfl)
      have hyb : List.find? (fun o => decide (o = y)) b.compartments = some y :=
        find_self_of_covers b.compartments a.compartments hb y
          (List.mem_of_find?_eq_some hya)
      rw [← Bool.not_eq_true] at hyout
      exact absurd (covers_single_true b.compartments y hyb) hyout
  constructor
  · simp [labelDominates, compareLabels, hab, hba]
  · simp [labelDominates, compareLabels, hab, hba]

/-- The dominance order is reflexive: every label dominates itself. -/
theorem label_dominates_reflexive (a : SecLabel) : labelDominates a a = true := by
  have hc := covers_refl a.compartments
  simp [labelDominates, compareLabels, hc]

/-- Equal labels (same level, same compartments) compare `Equal` and order
both ways — the deliberate-equality corner of the four-answer ordering. -/
theorem equal_labels_dominates_both (a b : SecLabel)
    (hlev : a.level = b.level) (hcomp : a.compartments = b.compartments) :
    labelDominates a b = true ∧ labelDominates b a = true := by
  have hab : covers a.compartments b.compartments = true := by
    rw [hcomp]; exact covers_refl b.compartments
  have hba : covers b.compartments a.compartments = true := by
    rw [← hcomp]; exact covers_refl a.compartments
  simp [labelDominates, compareLabels, hab, hba, hlev]

end Symbolic

#print axioms qadi_example_denies_both
#print axioms scalar_defect_allows_incomparable
#print axioms label_dominates_reflexive_concrete
#print axioms find_self_some
#print axioms find_self_of_covers
#print axioms covers_refl
#print axioms covers_trans
#print axioms covers_single_true
#print axioms incomparable_denies_both_ways
#print axioms label_dominates_reflexive
#print axioms equal_labels_dominates_both
