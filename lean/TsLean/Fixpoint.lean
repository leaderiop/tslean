import Std.Tactic.Do
import TsLean.Result

/-!
Reasoning about `partial_fixpoint`-defined while-loops (ADR-EL-007,
ADR-EL-010): the reusable termination and correctness pattern for the loops
the translator emits (T-P1-10).

The generic loop `TsLean.Fixpoint.whileLoop guard body s` is the shape the
translator lowers `while (g) { … }` to: a `partial_fixpoint` self-recursive
`JsResult` function over an explicit state.

**The pattern** (three steps, no admissibility proofs needed):

1. Give the loop a measure `μ : σ → Nat` with
   * `hpos`: guarded states have `1 ≤ μ s`, and
   * `hdec`: a successful body step decreases the measure:
     `guard s → body s = pure v → μ v + 1 = μ s`.
2. `whileLoop_eq_whileSpec` then proves, by induction on the measure, that
   the loop *equals* its step-indexed total unfolding `whileSpec`:
   `whileLoop guard body s = whileSpec guard body (μ s) s`.
3. With the body succeeding on every guarded state
   (`hbody : ∀ s, guard s → ∃ v, body s = pure v`),
   `whileLoop_eq_pure` gives the computed value and
   `whileLoop_run_ne_none` gives the divergence-freedom.

**Why not `whileLoop.fixpoint_induct`?** Lean 4.34.0 generates the
functional induction principle on demand and it applies to *admissible*
predicates. Termination (`run ≠ none`) is not admissible on the flat
`JsResult` order — the constant-`none` chain violates the `P ⊥` clause of
`admissible` — so the principle cannot express it. The unfolding equation
`whileLoop.eq_def` together with measure induction expresses everything the
pattern needs (both the result equality and termination) with core tactics
only. This finding is the T-P1-10 deliverable demanded by the task's
pitfalls section: the generated principles remain usable for partial
correctness through `fixpoint_induct` (see `Lean.Order.Example.find_spec`
in `Init/Internal/Order/Basic.lean`), but termination must go through the
measure-induction route implemented here.

Design reference: Aeneas `backends/lean/Aeneas/Std/WP.lean` (loop proofs
for the same carrier family).
-/
namespace TsLean.Fixpoint

/-- The generic checked while-loop (ADR-EL-010): `while guard(s) { s ← body(s) }`. -/
def whileLoop {σ ε : Type} (guard : σ → Bool) (body : σ → JsResult ε σ) (s : σ) :
    JsResult ε σ := do
  if guard s then
    let s' ← body s
    whileLoop guard body s'
  else pure s
  partial_fixpoint

/-- Step-indexed total unfolding of the loop: `whileSpec guard body k s` is
what the loop computes when it runs for at most `k` more iterations. A
total, structural function — its result is always a `pure` value whenever
the body succeeds (see `whileSpec_pure`), which is what makes the
termination corollary below possible. -/
def whileSpec {σ ε : Type} (guard : σ → Bool) (body : σ → JsResult ε σ) :
    Nat → σ → JsResult ε σ
  | 0, s => pure s
  | k + 1, s => if guard s then body s >>= whileSpec guard body k else pure s

/-- **Measure-based correctness**: the loop equals its step-indexed
unfolding at `μ s`. Hypotheses: guarded states have measure at least `1`
(`hpos`), and a successful body step decreases the measure by exactly one
(`hdec`). A `body` call that throws satisfies `hdec` vacuously — the throw
propagates identically on both sides, so no safety precondition is needed
for the equality itself. -/
theorem whileLoop_eq_whileSpec {σ ε : Type} (guard : σ → Bool) (body : σ → JsResult ε σ)
    (μ : σ → Nat)
    (hpos : ∀ s, guard s → 1 ≤ μ s)
    (hdec : ∀ s v, guard s → body s = pure v → μ v + 1 = μ s) :
    ∀ (k : Nat) (s : σ), μ s = k → whileLoop guard body s = whileSpec guard body k s := by
  intro k
  induction k with
  | zero =>
    intro s hμ
    rw [whileLoop.eq_def, whileSpec]
    split
    · exfalso
      rename_i hguard
      have := hpos s hguard
      omega
    · rfl
  | succ k ih =>
    intro s hμ
    by_cases hguard : guard s
    · rw [whileLoop.eq_def, whileSpec, ite_eq_left hguard, ite_eq_left hguard]
      cases hb : body s with
      | none => rfl
      | some a =>
        cases a with
        | error e => rfl
        | ok v =>
          have hμv : μ v = k := by
            have h1 := hdec s v hguard hb
            have h2 := hμ
            omega
          exact ih v hμv
    · rw [whileLoop.eq_def, whileSpec, ite_eq_right hguard, ite_eq_right hguard]

/-- The loop's observable result equals the step-indexed unfolding's. -/
theorem whileLoop_run_eq_whileSpec {σ ε : Type} (guard : σ → Bool) (body : σ → JsResult ε σ)
    (μ : σ → Nat)
    (hpos : ∀ s, guard s → 1 ≤ μ s)
    (hdec : ∀ s v, guard s → body s = pure v → μ v + 1 = μ s)
    (s : σ) :
    (whileLoop guard body s).run = (whileSpec guard body (μ s) s).run := by
  rw [whileLoop_eq_whileSpec guard body μ hpos hdec (μ s) s rfl]

/-- The step-indexed unfolding is pure-valued whenever the body succeeds on
every guarded state (structural on `k`). -/
theorem whileSpec_pure {σ ε : Type} (guard : σ → Bool) (body : σ → JsResult ε σ)
    (hbody : ∀ s, guard s → ∃ v, body s = pure v) :
    ∀ (k : Nat) (s : σ), ∃ v, whileSpec guard body k s = pure v := by
  intro k
  induction k with
  | zero => intro s; exact ⟨s, rfl⟩
  | succ k ih =>
    intro s
    by_cases hguard : guard s
    · rw [whileSpec, ite_eq_left hguard]
      obtain ⟨v, hv⟩ := hbody s hguard
      obtain ⟨w, hw⟩ := ih v
      rw [hv]
      simp only [pure_bind]
      exact ⟨w, hw⟩
    · rw [whileSpec, ite_eq_right hguard]
      exact ⟨s, rfl⟩

/-- **Termination** (`terminates_of_measure` style): if the body never
diverges on guarded states then the loop terminates — its `run` is `≠ none`.
Instance-level safety preconditions (e.g. "the accumulator stays in the
safe range") are discharged by the caller for the reachable states, as in
`Examples/While.lean`. -/
theorem whileLoop_run_ne_none {σ ε : Type} (guard : σ → Bool) (body : σ → JsResult ε σ)
    (μ : σ → Nat)
    (hpos : ∀ s, guard s → 1 ≤ μ s)
    (hdec : ∀ s v, guard s → body s = pure v → μ v + 1 = μ s)
    (hbody : ∀ s, guard s → (body s).run ≠ none)
    (s : σ) :
    (whileLoop guard body s).run ≠ none := by
  have hspec : whileLoop guard body s = whileSpec guard body (μ s) s :=
    whileLoop_eq_whileSpec guard body μ hpos hdec (μ s) s rfl
  rw [hspec]
  have hgen : ∀ (k : Nat) (s : σ), (whileSpec guard body k s).run ≠ none := by
    intro k
    induction k with
    | zero => intro s; simp [whileSpec]
    | succ k ih =>
      intro s
      rw [whileSpec]
      by_cases hguard : guard s
      · rw [ite_eq_left hguard]
        cases hb : body s with
        | none => exact absurd hb (hbody s hguard)
        | some a =>
          cases a with
          | error e =>
            have hr := hbody s hguard
            rw [hb] at hr
            show ExceptT.run (some (Except.error e)) ≠ none
            exact hr
          | ok v =>
            show ExceptT.run (whileSpec guard body k v) ≠ none
            exact ih v
      · rw [ite_eq_right hguard]
        simp
  exact hgen (μ s) s

/-- **Total correctness** (termination + value): if the body always
succeeds on guarded states with the measure decreasing, then the loop
terminates and returns exactly what the step-indexed unfolding computes. -/
theorem whileLoop_eq_pure {σ ε : Type} (guard : σ → Bool) (body : σ → JsResult ε σ)
    (μ : σ → Nat)
    (hpos : ∀ s, guard s → 1 ≤ μ s)
    (hdec : ∀ s v, guard s → body s = pure v → μ v + 1 = μ s)
    (hbody : ∀ s, guard s → ∃ v, body s = pure v)
    (s : σ) :
    ∃ v, whileLoop guard body s = pure v := by
  have hspec : whileLoop guard body s = whileSpec guard body (μ s) s :=
    whileLoop_eq_whileSpec guard body μ hpos hdec (μ s) s rfl
  obtain ⟨v, hv⟩ := whileSpec_pure guard body hbody (μ s) s
  rw [hspec, hv]
  exact ⟨v, rfl⟩
