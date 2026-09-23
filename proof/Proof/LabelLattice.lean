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

Next: general reflexivity/incomparability over symbolic labels (needs the
find-membership monotonicity aux lemma — recorded, not shipped).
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

#print axioms qadi_example_denies_both
#print axioms scalar_defect_allows_incomparable
#print axioms label_dominates_reflexive_concrete
