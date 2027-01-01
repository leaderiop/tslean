import Std.Tactic.Do
import TsLean.Result
import TsLean.Fixpoint

/-!
Example (T-P1-10): the translator's `partial_fixpoint` lowering of
`while (i < n) { acc += i; i++ }` proved with the measure-induction pattern
from `TsLean.Fixpoint` (ADR-EL-007, ADR-EL-010).

The loop is translated by hand exactly the way the translator lowers general
loops: a `partial_fixpoint` self-recursive `JsResult` function over an
explicit state, here the generic `TsLean.Fixpoint.whileLoop` shape. The
body is total (`pure`), so the loop's only failure channel is divergence;
the measure `μ s = n - s.1` discharges it (`whileLoop_run_ne_none`), and the
step-indexed unfolding invariant (`whileSpec` + `triSum`) gives the exact
computed value, the triangular sum of the counters below `n`.

This is the consumer-facing demonstration that the `Fixpoint.lean` pattern
terminates and computes for the loop shape the translator emits; the
generated induction principles cannot express the termination claim (the
flat `JsResult` order violates the `P ⊥` admissibility clause), which is
why the measure-induction route is the documented pattern.
-/
open TsLean

namespace TsLean.Examples.While

/-- Loop state: `(i, acc)` — the counter and the accumulated sum. -/
abbrev State := Nat × Nat

/-- Sum added to the accumulator by `k` more iterations starting at counter
`i`: `i + (i+1) + … + (i+k-1)`. -/
def triSum : Nat → Nat → Nat
  | _, 0 => 0
  | i, k + 1 => i + triSum (i + 1) k

/-- One iteration `acc += i; i++` — total, so only divergence can fail. -/
def triStep (s : State) : JsResult String State := pure (s.1 + 1, s.2 + s.1)

/-- Hand-translation of `while (i < n) { acc += i; i++ }` the way the
translator lowers general loops (ADR-EL-010): the generic
`TsLean.Fixpoint.whileLoop` `partial_fixpoint` shape. -/
def triLoop (n : Nat) (s : State) : JsResult String State :=
  Fixpoint.whileLoop (fun s => decide (s.1 < n)) triStep s

/-- Measure-based premises of the `Fixpoint.lean` pattern for this loop:
guarded states have measure at least 1, a successful body step decreases
the measure by exactly one, and the body never diverges. -/
theorem tri_hpos (n : Nat) : ∀ s : State, decide (s.1 < n) = true → 1 ≤ n - s.1 := by
  intro s h
  have hlt := decide_eq_true_eq.mp h
  omega

theorem tri_hdec (n : Nat) :
    ∀ s v : State, decide (s.1 < n) = true → triStep s = pure v → (n - v.1) + 1 = n - s.1 := by
  intro s v h hstep
  have hlt := decide_eq_true_eq.mp h
  simp only [triStep] at hstep
  have h2 : TsLean.run (pure (s.1 + 1, s.2 + s.1) : JsResult String State)
      = TsLean.run (pure v : JsResult String State) := by rw [hstep]
  rw [run_pure, run_pure] at h2
  injection h2 with h3
  injection h3 with h4
  simp only [← h4]
  omega

theorem tri_hbody (n : Nat) :
    ∀ s : State, decide (s.1 < n) = true → (triStep s).run ≠ none := by
  intro s _
  simp [triStep]

/-- The step-indexed unfolding of the triangular loop: after `k` more
iterations from `s` (never passing `n`) the pure value is
`(s.1 + k, s.2 + triSum s.1 k)` — the loop invariant. -/
theorem whileSpec_tri (n : Nat) :
    ∀ (k : Nat) (s : State), s.1 + k ≤ n →
      ∃ v, Fixpoint.whileSpec (fun s => decide (s.1 < n)) triStep k s = pure v
        ∧ v.1 = s.1 + k ∧ v.2 = s.2 + triSum s.1 k := by
  intro k
  induction k with
  | zero => intro s _; exact ⟨s, rfl, by simp, by simp [triSum]⟩
  | succ k ih =>
    intro s hk
    have hguard : s.1 < n := by omega
    obtain ⟨v, hv, hi, ha⟩ := ih (s.1 + 1, s.2 + s.1) (by omega)
    have hi' : v.1 = s.1 + 1 + k := hi
    have ha' : v.2 = s.2 + s.1 + triSum (s.1 + 1) k := ha
    refine ⟨v, ?_, by rw [hi']; omega, ?_⟩
    · rw [Fixpoint.whileSpec, ite_eq_left (decide_eq_true hguard), triStep]
      simp only [pure_bind]
      exact hv
    · rw [ha']
      simp only [triSum]
      omega

/-- **Termination**: the loop never diverges, from any initial state
(a state past `n` exits the loop immediately). -/
theorem triLoop_terminates (n : Nat) (s : State) :
    (triLoop n s).run ≠ none := by
  rw [triLoop]
  exact Fixpoint.whileLoop_run_ne_none (fun s => decide (s.1 < n)) triStep (fun s => n - s.1)
    (tri_hpos n) (tri_hdec n) (tri_hbody n) s

/-- **Value**: for `n` safe the loop terminates with the exact triangular
sum: the counter ends at `n` and the accumulator gained
`triSum s.1 (n - s.1) = s.1 + (s.1+1) + … + (n-1)`. -/
theorem triLoop_computes (n : Nat) (s : State) (hs : s.1 ≤ n) :
    ∃ v, triLoop n s = pure v ∧ v = (n, s.2 + triSum s.1 (n - s.1)) := by
  have hspec : triLoop n s = Fixpoint.whileSpec (fun s => decide (s.1 < n)) triStep (n - s.1) s :=
    Fixpoint.whileLoop_eq_whileSpec (fun s => decide (s.1 < n)) triStep (fun s => n - s.1)
      (tri_hpos n) (tri_hdec n) (n - s.1) s rfl
  have hs' : s.1 + (n - s.1) ≤ n := by omega
  obtain ⟨v, hv, hi, ha⟩ := whileSpec_tri n (n - s.1) s hs'
  rw [hspec, hv]
  refine ⟨v, rfl, ?_⟩
  exact Prod.ext (by rw [hi]; omega) (by rw [ha])

/-- Sanity: from `(0, 0)` with `n = 5` the accumulator gains
`0 + 1 + 2 + 3 + 4 = 10`. -/
example : triSum 0 5 = 10 := rfl

end TsLean.Examples.While
