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

section Lattice

/- INV-QD-019/023 helpers — all built on the Core find?/none web. -/

/-- A name absent from the list finds nothing. -/
theorem find_eq_none_of_not_mem (a : List String) (c : String) (h : c ∉ a) :
    a.find? (fun o => decide (o = c)) = none :=
  EffectLean.findEq_none_of_forall_false a _ (fun x hx => by
    by_cases hxc : x = c
    · subst hxc; exact absurd hx h
    · simpa [hxc] using rfl)

/-- Membership from a non-none equality lookup. -/
theorem mem_of_find_ne_none {a : List String} {c : String}
    (h : (a.find? (fun o => decide (o = c))) ≠ none) : c ∈ a := by
  cases hf : a.find? (fun o => decide (o = c)) with
  | none => exact absurd hf h
  | some z =>
    have hz : z = c := by simpa using List.find?_some hf
    have : z ∈ a := List.mem_of_find?_eq_some hf
    rw [hz] at this
    exact this

/-- A list covers its own filter: the filter only removes elements. -/
theorem covers_filter_self (a : List String) (p : String → Bool) :
    covers a (a.filter p) = true := by
  have h : (a.filter p).find? (fun c => decide (a.find? (fun o => decide (o = c)) = none)) = none := by
    apply EffectLean.findEq_none_of_forall_false
    intro c hc
    have hc' : c ∈ a := (List.mem_filter.mp hc).1
    simp [find_self_some a c hc']
  unfold covers
  rw [h]
  rfl

/-- A list covers the left summand of an append. -/
theorem covers_append_left (a b : List String) : covers (a ++ b) a = true := by
  have h : a.find? (fun c => decide ((a ++ b).find? (fun o => decide (o = c)) = none)) = none := by
    apply EffectLean.findEq_none_of_forall_false
    intro c hc
    have hmem : c ∈ a ++ b := List.mem_append.mpr (Or.inl hc)
    simp [find_self_some (a ++ b) c hmem]
  unfold covers
  rw [h]
  rfl

/-- Dominance composes from its two covers/level halves. -/
theorem label_dominates_of (a b : SecLabel) (hlev : a.level >= b.level)
    (hcov : covers a.compartments b.compartments = true) :
    labelDominates a b = true := by
  unfold labelDominates compareLabels
  simp [hlev, hcov]

/-- INV-QD-019 inversion: dominance yields its covers and level halves. -/
theorem covers_of_labelDominates (a b : SecLabel) (h : labelDominates a b = true) :
    covers a.compartments b.compartments = true ∧ a.level >= b.level := by
  by_cases hab : covers a.compartments b.compartments = true
  · refine ⟨hab, ?_⟩
    by_cases hlev : a.level >= b.level
    · exact hlev
    · by_cases hbA : b.level >= a.level ∧ covers b.compartments a.compartments = true
      · simp [labelDominates, compareLabels, hlev, hab, hbA] at h
      · simp [labelDominates, compareLabels, hlev, hab, hbA] at h
  · by_cases hbA : b.level >= a.level ∧ covers b.compartments a.compartments = true
    · simp [labelDominates, compareLabels, hab, hbA] at h
    · simp [labelDominates, compareLabels, hab, hbA] at h

/-- A union list covers its right summand (the filter keeps exactly the
elements of `b` that `a` lacks). -/
theorem covers_union_right (a b : List String) :
    covers (a ++ (b.filter (fun c => a.find? (fun o => decide (o = c)) = none))) b = true := by
  have h : b.find?
      (fun c => decide ((a ++ (b.filter (fun c => a.find? (fun o => decide (o = c)) = none))).find? (fun o => decide (o = c)) = none)) = none := by
    apply EffectLean.findEq_none_of_forall_false
    intro c hc
    by_cases hca : c ∈ a
    · have hmem : c ∈ a ++ (b.filter (fun c => a.find? (fun o => decide (o = c)) = none)) :=
        List.mem_append.mpr (Or.inl hca)
      rw [find_self_some _ c hmem]
      rfl
    · have h1 : a.find? (fun o => decide (o = c)) = none :=
        find_eq_none_of_not_mem a c (fun hx => hca hx)
      have hmem : c ∈ a ++ (b.filter (fun c => a.find? (fun o => decide (o = c)) = none)) :=
        List.mem_append.mpr (Or.inr (List.mem_filter.mpr ⟨hc, decide_eq_true h1⟩))
      rw [find_self_some _ c hmem]
      rfl
  unfold covers
  rw [h]
  rfl

/-- A list covers its own membership-filter (every kept element is a member). -/
theorem covers_filter_of (a b : List String) :
    covers b (a.filter (fun c => (b.find? (fun o => decide (o = c))) ≠ none)) = true := by
  have h : (a.filter (fun c => (b.find? (fun o => decide (o = c))) ≠ none)).find?
      (fun c => decide (b.find? (fun o => decide (o = c)) = none)) = none := by
    apply EffectLean.findEq_none_of_forall_false
    intro c hc
    by_cases hcb : c ∈ b
    · rw [find_self_some b c hcb]
      rfl
    · exfalso
      have hp := (List.mem_filter.mp hc).2
      rw [find_eq_none_of_not_mem b c hcb] at hp
      exact absurd hp (by decide)
  unfold covers
  rw [h]
  rfl

/-- INV-QD-023, the bound laws: the join dominates both operands; both
operands dominate the meet — symbolic labels. -/
theorem join_upper_bound (a b : SecLabel) :
    labelDominates (joinLabel a b) a = true ∧ labelDominates (joinLabel a b) b = true := by
  by_cases h : a.level >= b.level
  · have h1 : (joinLabel a b).level = a.level := by simp [joinLabel, h]
    have hcovA : covers (joinLabel a b).compartments a.compartments = true := by
      simp only [joinLabel]; exact covers_append_left _ _
    have hcovB : covers (joinLabel a b).compartments b.compartments = true := by
      simp only [joinLabel]; exact covers_union_right _ _
    exact ⟨label_dominates_of _ _ (by omega) hcovA, label_dominates_of _ _ (by omega) hcovB⟩
  · have h1 : (joinLabel a b).level = b.level := by simp [joinLabel, h]
    have hcovA : covers (joinLabel a b).compartments a.compartments = true := by
      simp only [joinLabel]; exact covers_append_left _ _
    have hcovB : covers (joinLabel a b).compartments b.compartments = true := by
      simp only [joinLabel]; exact covers_union_right _ _
    exact ⟨label_dominates_of _ _ (by omega) hcovA, label_dominates_of _ _ (by omega) hcovB⟩

theorem meet_lower_bound (a b : SecLabel) :
    labelDominates a (meetLabel a b) = true ∧ labelDominates b (meetLabel a b) = true := by
  have hcovA : covers a.compartments (meetLabel a b).compartments = true := by
    simp only [meetLabel]; exact covers_filter_self _ _
  have hcovB : covers b.compartments (meetLabel a b).compartments = true := by
    simp only [meetLabel]; exact covers_filter_of _ _
  refine ⟨label_dominates_of _ _ ?levA hcovA, label_dominates_of _ _ ?levB hcovB⟩
  case levA =>
    by_cases h : a.level >= b.level
    · have h1 : (meetLabel a b).level = b.level := by simp [meetLabel, h]
      omega
    · have h1 : (meetLabel a b).level = a.level := by simp [meetLabel, h]
      omega
  case levB =>
    by_cases h : a.level >= b.level
    · have h1 : (meetLabel a b).level = b.level := by simp [meetLabel, h]
      omega
    · have h1 : (meetLabel a b).level = a.level := by simp [meetLabel, h]
      omega
/-- INV-QD-023, absorption — the laws that distinguish a lattice from any two
functions that happen to return bounds, stated in the order the invariant
cares about: re-joining the meet changes nothing that any dominance test can
observe (mutual dominance with `a`). -/
theorem join_meet_absorption (a b : SecLabel) :
    labelDominates (joinLabel a (meetLabel a b)) a = true
      ∧ labelDominates a (joinLabel a (meetLabel a b)) = true := by
  have hcomp : (joinLabel a (meetLabel a b)).compartments = a.compartments := by
    simp only [joinLabel, meetLabel]
    rw [List.filter_eq_nil_iff.mpr ?_, List.append_nil]
    intro c hc
    have hc' : c ∈ a.compartments := (List.mem_filter.mp hc).1
    simp [find_self_some a.compartments c hc']
  by_cases h : a.level >= b.level
  · have hm : (meetLabel a b).level = b.level := by simp [meetLabel, h]
    have hj : (joinLabel a (meetLabel a b)).level = a.level := by simp [joinLabel, hm, h]
    exact ⟨label_dominates_of _ _ (by omega) (by rw [hcomp]; exact covers_refl a.compartments),
           label_dominates_of _ _ (by omega) (by rw [hcomp]; exact covers_refl a.compartments)⟩
  · have hm : (meetLabel a b).level = a.level := by simp [meetLabel, h]
    have hj : (joinLabel a (meetLabel a b)).level = a.level := by simp [joinLabel, hm, h]
    exact ⟨label_dominates_of _ _ (by omega) (by rw [hcomp]; exact covers_refl a.compartments),
           label_dominates_of _ _ (by omega) (by rw [hcomp]; exact covers_refl a.compartments)⟩

/-- INV-QD-019, transitivity: dominance composes — the Bell–LaPadula flow
property (read source, write sink, sink dominates source) is a consequence. -/
theorem label_dominates_transitive (a b c : SecLabel)
    (hab : labelDominates a b = true) (hbc : labelDominates b c = true) :
    labelDominates a c = true := by
  obtain ⟨habc, hlevab⟩ := covers_of_labelDominates a b hab
  obtain ⟨hbcc, hlevbc⟩ := covers_of_labelDominates b c hbc
  exact label_dominates_of a c (Nat.le_trans hlevbc hlevab)
    (covers_trans a.compartments b.compartments c.compartments habc hbcc)

/-- INV-QD-019, antisymmetry as the implication (qadi's own enforcement form):
mutual dominance forces equal levels — and mutual covers, stated directly. -/
theorem mutual_dominance_forces_equal_level (a b : SecLabel)
    (hab : labelDominates a b = true) (hba : labelDominates b a = true) :
    a.level = b.level := by
  obtain ⟨_, hlevab⟩ := covers_of_labelDominates a b hab
  obtain ⟨_, hlevba⟩ := covers_of_labelDominates b a hba
  omega

theorem mutual_dominance_forces_mutual_covers (a b : SecLabel)
    (hab : labelDominates a b = true) (hba : labelDominates b a = true) :
    covers a.compartments b.compartments = true ∧ covers b.compartments a.compartments = true :=
  ⟨(covers_of_labelDominates a b hab).1, (covers_of_labelDominates b a hba).1⟩

/-- The under-classification hazard (INV-QD-023's security reason): the
"higher level, carry ITS compartments" join is DOMINATED by the correct one. -/
def mistakenJoin (a b : SecLabel) : SecLabel :=
  { level := if a.level >= b.level then a.level else b.level, compartments := b.compartments }

theorem under_classifies_hazard (a b : SecLabel) :
    labelDominates (joinLabel a b) (mistakenJoin a b) = true := by
  apply label_dominates_of
  · unfold mistakenJoin joinLabel
    by_cases h : a.level >= b.level
    · simp [h]
    · simp [h, Nat.le_refl]
  · simp only [joinLabel]
    exact covers_union_right _ _

/-- And the domination is strict on a witness: (2,[A]) joined with (1,[B]) is
(2,[A,B]); the mistaken join is (2,[B]), which dominates it back NOT — a
reader cleared for [B] alone would read [A,B] material under the mistake. -/
def witnessA : SecLabel := { level := 2, compartments := ["A"] }
def witnessB : SecLabel := { level := 1, compartments := ["B"] }

theorem mistaken_is_strict_witness :
    labelDominates (joinLabel witnessA witnessB) (mistakenJoin witnessA witnessB) = true
      ∧ labelDominates (mistakenJoin witnessA witnessB) (joinLabel witnessA witnessB) = false := by
  constructor
  · exact under_classifies_hazard witnessA witnessB
  · unfold mistakenJoin joinLabel witnessA witnessB
    decide

end Lattice

#print axioms find_eq_none_of_not_mem
#print axioms mem_of_find_ne_none
#print axioms covers_filter_self
#print axioms covers_append_left
#print axioms label_dominates_of
#print axioms covers_of_labelDominates
