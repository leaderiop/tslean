import TsLean.Examples.EmittedLoops

/-!
# Proofs about emitted loops (T-P2-35)

Every theorem here is about a function of `EmittedLoops.lean`, the
translator's output for `packages/translate/test/fixtures/loops/input.ts`
(regenerated and byte-compared by `pnpm check`), proved with the
`TsLean.Loop` reasoning principles:

| Principle | Lemma | Demonstrated by |
|---|---|---|
| value / invariant rule (total) | `run_bind_eq_of_measure` | `sumBelow_eq`, `breakContinue_of_lt`, `firstAbove_eq` |
| the rule as a facade triple | `run_spec` (`@[tsl_spec]`), with the JsNum leaf specs (`TsLean.Spec`) | `sumBelow_spec` |
| termination by a measure | `run_bind_run_ne_none` | `sumBelow_terminates` |
| step-indexed unfolding | `run_eq_runSpec` | `sumBelow_four` |
| partial correctness | `run_sat_partial` | `firstAbove_returns_above` |
| early exits: `break`/`return`/fault | `run_unfold`, `run_eq_failModel_of_body` | `sumBelow_nonpos`, `breakContinue_spec` (`break`, and the fault at `frac`), `firstAbove_eq` (`return`), `forever_nan`, `forever_frac` |
| divergence | `run_bind_eq_none_of_invariant` | `firstAbove_zero_diverges`, `forever_diverges` |

The JavaScript meaning of each statement is checked against fresh Node runs
of the same fixture by `scripts/gen-loop-examples.mjs --check` (a `pnpm
check` step), including the divergence statements (the Node call must not
return before the timeout).

JsNum premises: the model is exact on safe integers (EL-COMP-006 §1); a
statement about a value therefore assumes every intermediate value is a safe
integer (`JsNum.safeInt`), which is where JavaScript and the model agree.
-/

namespace TsLean.Examples.EmittedLoopProofs

open TsLean TsLean.Loop Std.Do
open TsLean.Examples.EmittedLoops.TsLeanCorpus.Packages.Translate.Test.Fixtures.Loops.Input

attribute [local simp] TsLean.Spec.pure_inj

/-! ## `sumBelow`: `while (i < n) { s = s + i; i = i + 1 }` -/

theorem tri_nonneg (k t : Int) (h0 : 0 ≤ k) (ht : 2 * t = k * (k - 1)) : 0 ≤ t := by
  by_cases h : k = 0
  · subst h; omega
  · have := Int.mul_nonneg h0 (show 0 ≤ k - 1 by omega); omega

theorem tri_step_le (k m : Int) (h0 : 0 ≤ k) (h : k < m) :
    (k + 1) * (k + 1 - 1) ≤ m * (m - 1) := by
  have h1 : k + 1 ≤ m := h
  have h2 : k ≤ m - 1 := by omega
  have := Int.mul_le_mul h1 h2 (by omega) (by omega)
  simpa using this

/-- `m` itself is safe when the closed form is (`m ≤ m(m-1)/2` from `m = 3`). -/
theorem safe_of_tri (m : Int) (h0 : 0 ≤ m) (hsum : JsNum.safeInt (m * (m - 1) / 2)) :
    JsNum.safeInt m := by
  simp only [JsNum.safeInt, JsNum.MAX_SAFE] at *
  by_cases h3 : m ≤ 2
  · omega
  · have : 2 * m ≤ m * (m - 1) := by
      have := Int.mul_le_mul_of_nonneg_left (show (2 : Int) ≤ m - 1 by omega) h0
      rw [Int.mul_comm] at this
      exact this
    omega

/-- **`sumBelow(m) = m(m-1)/2`** for an integral `m ≥ 0` whose result is a
safe integer (every partial sum is then safe too). Value rule: the
invariant `2·s = i·(i-1) ∧ 0 ≤ i ≤ m`, the measure `m - i`. -/
theorem sumBelow_eq {ε : Type} (m : Int) (h0 : 0 ≤ m)
    (hsum : JsNum.safeInt (m * (m - 1) / 2)) :
    sumBelow (ε := ε) (JsNum.int m) = pure (JsNum.int (m * (m - 1) / 2)) := by
  have hm := safe_of_tri m h0 hsum
  unfold sumBelow
  dsimp only
  apply run_bind_eq_of_measure
    (μ := fun st => match st.1 with | .int k => (m - k).toNat | _ => 0)
    (I := fun st => ∃ k t, st = (JsNum.int k, JsNum.int t) ∧ 0 ≤ k ∧ k ≤ m ∧ 2 * t = k * (k - 1))
    (ok := fun v => v.2.2 = JsNum.int (m * (m - 1) / 2))
  · rintro st ⟨k, t, rfl, hk0, hkm, ht⟩
    have htk : 2 * (t + k) = (k + 1) * (k + 1 - 1) := by grind
    have ht0 := tri_nonneg k t hk0 ht
    by_cases hlt : k < m
    · -- the test holds: both additions are safe, the state steps to `(k + 1, t + k)`
      have hle := tri_step_le k m hk0 hlt
      simp only [JsNum.safeInt, JsNum.MAX_SAFE] at hm hsum
      have hs1 : JsNum.safeInt t := by simp only [JsNum.safeInt, JsNum.MAX_SAFE]; omega
      have hs2 : JsNum.safeInt k := by simp only [JsNum.safeInt, JsNum.MAX_SAFE]; omega
      have hs3 : JsNum.safeInt (t + k) := by simp only [JsNum.safeInt, JsNum.MAX_SAFE]; omega
      have hs4 : JsNum.safeInt 1 := by decide
      have hs5 : JsNum.safeInt (k + 1) := by simp only [JsNum.safeInt, JsNum.MAX_SAFE]; omega
      refine ⟨.next (JsNum.int (k + 1), JsNum.int (t + k)), ?_, ?_⟩
      · simp only [JsNum.lt, hlt, decide_true, JsNum.add_int_safe hs1 hs2 hs3,
          JsNum.add_int_safe hs2 hs4 hs5]
        rfl
      · refine ⟨⟨k + 1, t + k, rfl, by omega, by omega, htk⟩, ?_⟩
        simp only
        omega
    · -- the test fails at `i = m`: the loop is left normally with `s = m(m-1)/2`
      have hkm' : k = m := by omega
      subst hkm'
      refine ⟨.done .normal (JsNum.int k, JsNum.int t), ?_, ?_⟩
      · simp only [JsNum.lt, hlt, decide_false]
        rfl
      · show JsNum.int t = JsNum.int (k * (k - 1) / 2)
        congr 1
        omega
  · rintro ⟨c, i, s⟩ h
    simp only at h
    subst h
    rfl
  · exact ⟨0, 0, rfl, Int.le_refl 0, h0, by simp⟩

/-- `sumBelow(m) = 0` for `m ≤ 0`: the first test fails (early exit,
`run_unfold` once). -/
theorem sumBelow_nonpos {ε : Type} (m : Int) (h : m ≤ 0) :
    sumBelow (ε := ε) (JsNum.int m) = pure (JsNum.int 0) := by
  unfold sumBelow
  dsimp only
  rw [run_unfold]
  simp [JsNum.lt, show ¬(0 < m) by omega]

/-- `sumBelow(NaN) = 0`: `i < NaN` is false. -/
theorem sumBelow_nan {ε : Type} : sumBelow (ε := ε) JsNum.nan = pure (JsNum.int 0) := by
  unfold sumBelow
  dsimp only
  rw [run_unfold]
  simp [JsNum.lt]

/-- The same fact as a `TsLean.Spec` triple, proved with the facade alone
(T-P2-44): the registered loop rule `run_spec` leaves the loop's `Variant`
(invariant and measure), its establishment at entry, and one iteration. In
the iteration, destructuring the invariant makes the state concrete, a second
`tsl_vcgen` steps over `i < n` and the two additions with the JsNum leaf specs
(`JsNum.lt_int_spec`, `JsNum.add_int_spec`, whose §1 safety premises
`tsl_finish` discharges from `hsafe`), and `tsl_finish` sees through the
state's projections (`i✝ := (JsNum.int k, JsNum.int t).fst`). What is left is
the invariant at `(k + 1, t + k)` and the decrease of the measure. -/
theorem sumBelow_spec {ε : Type} (m : Int) (h0 : 0 ≤ m)
    (hsum : JsNum.safeInt (m * (m - 1) / 2)) :
    ⦃⌜True⌝⦄ sumBelow (ε := ε) (JsNum.int m) ⦃⇓ r => ⌜r = JsNum.int (m * (m - 1) / 2)⌝⦄ := by
  have hm := safe_of_tri m h0 hsum
  tsl_vcgen [sumBelow]
  case V =>
    exact ⟨fun st => ∃ k t, st = (JsNum.int k, JsNum.int t) ∧ 0 ≤ k ∧ k ≤ m ∧ 2 * t = k * (k - 1),
      fun st => match st.1 with | .int k => (m - k).toNat | _ => 0⟩
  case hinit => exact ⟨0, 0, rfl, Int.le_refl 0, h0, by simp⟩
  case hbody st hst =>
    obtain ⟨k, t, rfl, hk0, hkm, ht⟩ := hst
    -- the arithmetic: while `k < m`, every operand and sum of the iteration is safe
    have hsafe : k < m → JsNum.safeInt t ∧ JsNum.safeInt k ∧ JsNum.safeInt (t + k) ∧
        JsNum.safeInt (k + 1) := by
      intro hlt
      have hle := tri_step_le k m hk0 hlt
      have ht0 := tri_nonneg k t hk0 ht
      have htk : 2 * (t + k) = (k + 1) * (k + 1 - 1) := by grind
      simp only [JsNum.safeInt, JsNum.MAX_SAFE] at hm hsum ⊢
      omega
    tsl_vcgen
    tsl_finish
    exact ⟨⟨k + 1, t + k, ⟨rfl, rfl⟩, by omega, by omega, by grind⟩, by omega⟩

/-! ## Termination and the step-indexed unfolding -/

/-- **Termination** (`run_bind_run_ne_none`): `sumBelow(m)` terminates for
EVERY integral `m` — with the sum, or with a model failure once a partial sum
leaves the safe range (where JavaScript would round) — it never diverges.
Measure `m - i`; each iteration terminates (its operations are total). -/
theorem sumBelow_terminates {ε : Type} (m : Int) :
    TsLean.run (sumBelow (ε := ε) (JsNum.int m)) ≠ none := by
  unfold sumBelow
  dsimp only
  apply run_bind_run_ne_none
    (μ := fun st => match st.1 with | .int k => (m - k).toNat | _ => 0)
    (I := fun st => ∃ k t, st = (JsNum.int k, JsNum.int t) ∧ (k ≤ m ∨ k = 0))
  · rintro st st' ⟨k, t, rfl, hk⟩ h
    by_cases hlt : k < m
    · simp only [JsNum.lt, hlt, decide_true, JsNum.add] at h
      split at h <;> split at h <;> simp at h
      all_goals first
        | (subst h; exact ⟨⟨k + 1, t + k, rfl, Or.inl (by omega)⟩, by simp; omega⟩)
        | cases h
    · simp [JsNum.lt, hlt] at h
  · rintro st ⟨k, t, rfl, hk⟩
    simp only [JsNum.lt, JsNum.add]
    by_cases hmk : k < m <;> simp [hmk] <;> split <;> split <;> simp <;> nofun
  · intro v
    simp
  · exact ⟨0, 0, rfl, Or.inr rfl⟩

/-- **The step-indexed unfolding** (`run_eq_runSpec`): the loop of
`sumBelow(4)` equals its structural unfolding at fuel `5` (the measure
`4 - i` is at most `4`), which evaluates by `rfl` — the `partial_fixpoint`
`run` itself does not reduce. -/
theorem sumBelow_four {ε : Type} : sumBelow (ε := ε) (JsNum.int 4) = pure (JsNum.int 6) := by
  unfold sumBelow
  dsimp only
  rw [run_eq_runSpec _ (fun st => match st.1 with | .int k => (4 - k).toNat | _ => 0)
    (fun st => ∃ k t, st = (JsNum.int k, JsNum.int t) ∧ 0 ≤ k ∧ k ≤ 4) ?hdec 5 _
    ⟨0, 0, rfl, by decide, by decide⟩ (by decide)]
  · rfl
  · rintro st st' ⟨k, t, rfl, hk0, hk4⟩ h
    by_cases hlt : k < 4
    · simp only [JsNum.lt, hlt, decide_true, JsNum.add] at h
      split at h <;> split at h <;> simp at h
      all_goals first
        | (subst h; exact ⟨⟨k + 1, t + k, rfl, by omega, by omega⟩, by simp; omega⟩)
        | cases h
    · simp [JsNum.lt, hlt] at h

/-! ## `breakContinue`: `for (i = 0; i < n; i++) { if (i === 2) continue; if (i === 5) break; s += i }` -/

/-- The JavaScript meaning of `breakContinue(m)` for an integral `m`: the sum
of the `i` in `[0, min(m, 5))` other than `2` (`continue` skips `2`, `break`
stops at `5`). -/
def bcSum (m : Int) : Int :=
  (((List.range (min m 5).toNat).filter (fun i => i != 2)).sum : Nat)

theorem bcSum_of_nonpos {m : Int} (h : m ≤ 0) : bcSum m = 0 := by
  have : (min m 5).toNat = 0 := by omega
  simp [bcSum, this]

theorem bcSum_of_ge {m : Int} (h : 5 ≤ m) : bcSum m = 8 := by
  have : (min m 5).toNat = 5 := by omega
  simp [bcSum, this]
  decide

@[simp] theorem bcSum_0 : bcSum 0 = 0 := by decide
@[simp] theorem bcSum_1 : bcSum 1 = 0 := by decide
@[simp] theorem bcSum_2 : bcSum 2 = 1 := by decide
@[simp] theorem bcSum_3 : bcSum 3 = 1 := by decide
@[simp] theorem bcSum_4 : bcSum 4 = 4 := by decide
@[simp] theorem bcSum_5 : bcSum 5 = 8 := by decide

/-- The loop, for any bound `n` that compares against `0 … 5` like the
integer `m` does. Value rule with the invariant "`s` is the sum so far, `i`
in `[0, 5]`, `i ≤ m` unless `i = 0`" and the measure `5 - i`: the `continue`
at `2` steps without adding, the `break` at `5` leaves normally, the failed
test leaves normally. -/
theorem breakContinue_of_lt {ε : Type} (n : JsNum) (m : Int)
    (hlt : ∀ k : Int, 0 ≤ k → k ≤ 5 →
      (JsNum.lt (JsNum.int k) n : JsResult ε Bool) = pure (decide (k < m))) :
    breakContinue (ε := ε) n = pure (JsNum.int (bcSum m)) := by
  unfold breakContinue
  simp only [pure_bind]
  apply run_bind_eq_of_measure
    (μ := fun st => match st.2 with | .int k => (5 - k).toNat | _ => 0)
    (I := fun st => ∃ k : Int, 0 ≤ k ∧ k ≤ 5 ∧ (k = 0 ∨ k ≤ m) ∧
      st = (JsNum.int (bcSum k), JsNum.int k))
    (ok := fun v => v.2.1 = JsNum.int (bcSum m))
  · rintro st ⟨k, hk0, hk5, hkm, rfl⟩
    rw [hlt k hk0 hk5]
    by_cases hm : k < m
    · -- the test holds: `continue` at 2, `break` at 5, otherwise add and step
      have hcases : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 := by omega
      rcases hcases with rfl | rfl | rfl | rfl | rfl | rfl <;>
      simp [hm, JsNum.strictEq, JsNum.add, JsNum.safeInt, JsNum.MAX_SAFE, StepPost]
      all_goals first
        | exact (bcSum_of_ge (by omega)).symm
        | exact ⟨_, by decide, by decide, Or.inr (by omega), by simp, rfl⟩
    · -- the test fails: the loop is left normally with the sum so far
      refine ⟨.done .normal (JsNum.int (bcSum k), JsNum.int k), by simp [hm], ?_⟩
      show JsNum.int (bcSum k) = JsNum.int (bcSum m)
      rcases hkm with rfl | hkm
      · rw [bcSum_of_nonpos (by omega), bcSum_of_nonpos (by omega)]
      · rw [show k = m by omega]
  · rintro ⟨c, s, i⟩ h
    simp only at h
    subst h
    rfl
  · exact ⟨0, by decide, by decide, Or.inl rfl, rfl⟩

/-- **`breakContinue`, completely characterised.** An integral `n` gives the
sum of `[0, min(n, 5)) \ {2}` (no safety premise: every intermediate value is
at most `8`); `NaN` and `-Infinity` fail the first test (`0`); `+Infinity`
runs to the `break` (`8`); a non-integral finite `n` is a model failure at
the first comparison (the fault rule: the loop is left with the fault) —
the model's documented boundary, never a wrong value. -/
theorem breakContinue_spec {ε : Type} (n : JsNum) :
    breakContinue (ε := ε) n = match n with
      | .int m => pure (JsNum.int (bcSum m))
      | .negZero | .nan | .negInf => pure (JsNum.int 0)
      | .posInf => pure (JsNum.int 8)
      | .frac _ => failModel .nonIntegral := by
  cases n with
  | int m => exact breakContinue_of_lt _ m (fun _ _ _ => rfl)
  | negZero => exact breakContinue_of_lt _ 0 (fun k h0 _ => by simp [JsNum.lt])
  | nan => exact breakContinue_of_lt _ 0 (fun k h0 _ => by simp [JsNum.lt]; omega)
  | negInf => exact breakContinue_of_lt _ 0 (fun k h0 _ => by simp [JsNum.lt]; omega)
  | posInf => exact breakContinue_of_lt _ 6 (fun k _ h5 => by simp [JsNum.lt]; omega)
  | frac =>
    unfold breakContinue
    simp only [pure_bind]
    rw [run_eq_failModel_of_body _ _ ModelError.nonIntegral (by rfl)]
    rfl

/-- The values: `breakContinue(10) = 8`, `breakContinue(3) = 1` (the
T-P2-32 Node rows). -/
example {ε : Type} : breakContinue (ε := ε) (JsNum.int 10) = pure (JsNum.int 8) := by
  rw [breakContinue_spec]
  dsimp only
  rw [bcSum_of_ge (by decide)]
example {ε : Type} : breakContinue (ε := ε) (JsNum.int 3) = pure (JsNum.int 1) := by
  rw [breakContinue_spec]
  dsimp only
  rw [bcSum_3]

/-! ## `firstAbove`: `while (true) { if (x > limit) return x; x = x * 2 }` -/

theorem pow_two_pos (j : Nat) : (0 : Int) < 2 ^ j := Int.pow_pos (by decide)

theorem mul_pow_le {a : Int} (ha : 0 < a) {j k : Nat} (h : j ≤ k) : a * 2 ^ j ≤ a * 2 ^ k := by
  apply Int.mul_le_mul_of_nonneg_left _ (Int.le_of_lt ha)
  have := Nat.pow_le_pow_right (show 0 < 2 by decide) h
  have e1 : ((2 ^ j : Nat) : Int) = (2 : Int) ^ j := by simp
  have e2 : ((2 ^ k : Nat) : Int) = (2 : Int) ^ k := by simp
  rw [← e1, ← e2]
  exact Int.ofNat_le.mpr this

/-- **`firstAbove(a, b)` returns the first element of `a, 2a, 4a, …` above
`b`** (early `return` from `while (true)`): for `a > 0`, `k` the least index
with `a·2^k > b`, and `a·2^k` a safe integer (so every doubling before it is
exact). Value rule with the invariant `x = a·2^j, j ≤ k`, the measure
`a·2^k - x`; the `return` outcome `Ctl.ret` carries the value to the code
after the loop, which returns it. -/
theorem firstAbove_eq {ε : Type} (a b : Int) (k : Nat) (ha : 0 < a)
    (hk : b < a * 2 ^ k) (hmin : ∀ j < k, a * 2 ^ j ≤ b) (hsafe : a * 2 ^ k ≤ JsNum.MAX_SAFE) :
    firstAbove (ε := ε) (JsNum.int a) (JsNum.int b) = pure (JsNum.int (a * 2 ^ k)) := by
  unfold firstAbove
  dsimp only
  apply run_bind_eq_of_measure
    (μ := fun x => match x with | .int v => (a * 2 ^ k - v).toNat | _ => 0)
    (I := fun x => ∃ j, j ≤ k ∧ x = JsNum.int (a * 2 ^ j))
    (ok := fun v => v.1 = .ret (JsNum.int (a * 2 ^ k)))
  · rintro x ⟨j, hjk, rfl⟩
    have hpos : 0 < a * 2 ^ j := Int.mul_pos ha (pow_two_pos j)
    by_cases hb : b < a * 2 ^ j
    · -- above the bound: `return x`, and it is the `k`-th (no earlier one was)
      have hjk' : j = k := by
        rcases Nat.lt_or_ge j k with h | h
        · have := hmin j h; omega
        · omega
      subst hjk'
      refine ⟨.done (.ret (JsNum.int (a * 2 ^ j))) (JsNum.int (a * 2 ^ j)), ?_, rfl⟩
      simp [JsNum.gt, JsNum.lt, hb]
    · -- not yet: double (exact, at most the `k`-th) and continue
      have hjk' : j < k := by
        rcases Nat.lt_or_ge j k with h | h
        · exact h
        · have : j = k := by omega
          subst this; omega
      have hle := mul_pow_le ha (show j + 1 ≤ k from hjk')
      have hdbl : a * 2 ^ (j + 1) = a * 2 ^ j * 2 := by rw [Int.pow_succ, Int.mul_assoc]
      have hs1 : JsNum.safeInt (a * 2 ^ j) := by
        simp only [JsNum.safeInt, JsNum.MAX_SAFE] at *; omega
      have hs2 : JsNum.safeInt 2 := by decide
      have hs3 : JsNum.safeInt (a * 2 ^ j * 2) := by
        simp only [JsNum.safeInt, JsNum.MAX_SAFE] at *; omega
      refine ⟨.next (JsNum.int (a * 2 ^ (j + 1))), ?_, ⟨j + 1, hjk', rfl⟩, ?_⟩
      · simp [JsNum.gt, JsNum.lt, hb, JsNum.mul_int_safe hs1 hs2 hs3 (.inr ⟨by omega, by decide⟩), hdbl]
      · show (a * 2 ^ k - a * 2 ^ (j + 1)).toNat < (a * 2 ^ k - a * 2 ^ j).toNat
        omega
  · rintro ⟨c, x⟩ h
    simp only at h
    subst h
    rfl
  · exact ⟨0, Nat.zero_le _, by simp⟩

/-- The T-P2-32 Node rows: `firstAbove(3, 20) = 24`, `firstAbove(50, 20) = 50`. -/
example {ε : Type} : firstAbove (ε := ε) (JsNum.int 3) (JsNum.int 20) = pure (JsNum.int 24) :=
  firstAbove_eq 3 20 3 (by decide) (by decide) (by decide) (by decide)
example {ε : Type} : firstAbove (ε := ε) (JsNum.int 50) (JsNum.int 20) = pure (JsNum.int 50) :=
  firstAbove_eq 50 20 0 (by decide) (by decide) (by decide) (by decide)

/-- **Partial correctness** (`run_sat_partial`, no termination argument):
for ANY `x` and `limit`, if `firstAbove` returns `r`, then `r > limit`. The
only way out of `while (true)` is the `return`, taken when `x > limit`. -/
theorem firstAbove_returns_above {ε : Type} (x limit r : JsNum)
    (h : firstAbove (ε := ε) x limit = pure r) :
    (JsNum.gt r limit : JsResult ε Bool) = pure true := by
  unfold firstAbove at h
  dsimp only at h
  obtain ⟨v, hv, hk⟩ := (TsLean.Spec.bind_eq_pure_iff _ _ _).1 h
  have hok := ok_of_run_eq_pure _ (fun _ => True)
    (fun v => ∀ y, v.1 = .ret y → (JsNum.gt y limit : JsResult ε Bool) = pure true)
    (fun _ => True) (fun s _ => by
      simp only [Bool.not_true, Bool.false_eq_true, ite_false]
      rw [Sat_bind]
      cases hg : (JsNum.gt s limit : JsResult ε Bool) with
      | none => trivial
      | some res =>
        cases res with
        | error f => trivial
        | ok g =>
          cases g with
          | true =>
            intro y hy
            cases hy
            exact hg
          | false =>
            change Sat _ _ _ (if false = true then pure (Step.done (.ret s) s)
              else (JsNum.mul s (JsNum.int 2) >>= fun a => pure (Step.next a)))
            simp only [Bool.false_eq_true, ite_false]
            rw [Sat_bind]
            unfold Sat
            cases (JsNum.mul s (JsNum.int 2) : JsResult ε JsNum) with
            | none => trivial
            | some res => cases res <;> trivial) x trivial v hv
  rcases v with ⟨c, st⟩
  cases c with
  | ret y =>
    simp only at hk
    have : y = r := TsLean.Spec.pure_inj.1 hk
    subst this
    exact hok y rfl
  | normal => cases hk
  | brk t => cases hk
  | cont t => cases hk

/-- **Divergence** (`run_bind_eq_none_of_invariant`): `firstAbove(0, b)` for
`b ≥ 0` never returns — `0 · 2 = 0` is never above `b`; the model denotes it
`none` (JavaScript loops forever). -/
theorem firstAbove_zero_diverges {ε : Type} (b : Int) (hb : 0 ≤ b) :
    TsLean.run (firstAbove (ε := ε) (JsNum.int 0) (JsNum.int b)) = none := by
  unfold firstAbove
  dsimp only
  apply run_bind_eq_none_of_invariant _ (fun x => x = JsNum.int 0) _ _ rfl
  rintro x rfl
  refine ⟨JsNum.int 0, rfl, ?_⟩
  simp [JsNum.gt, JsNum.lt, show ¬(b < 0) by omega, JsNum.mul, JsNum.safeInt, JsNum.MAX_SAFE]

/-! ## `forever`: `while (i === i) { i = i }` -/

/-- **Divergence**: `forever(n)` never returns for any `n` but `NaN` (and the
model's non-integral boundary): `i === i` holds forever. -/
theorem forever_diverges {ε : Type} (n : JsNum) (hnan : n ≠ .nan) (hfrac : ∀ v, n ≠ .frac v) :
    TsLean.run (forever (ε := ε) n) = none := by
  unfold forever
  dsimp only
  apply run_bind_eq_none_of_invariant _ (fun x => x = n) _ _ rfl
  rintro x rfl
  refine ⟨x, rfl, ?_⟩
  cases x with
  | int v => simp [JsNum.strictEq]
  | negZero => simp [JsNum.strictEq]
  | posInf => simp [JsNum.strictEq]
  | negInf => simp [JsNum.strictEq]
  | nan => exact absurd rfl hnan
  | frac v => exact absurd rfl (hfrac v)

/-- `forever(NaN) = NaN`: `NaN === NaN` is false, the only exit. -/
theorem forever_nan {ε : Type} : forever (ε := ε) JsNum.nan = pure JsNum.nan := by
  unfold forever
  dsimp only
  rw [run_unfold]
  simp [JsNum.strictEq]

/-- A non-integral finite `n` is the model's boundary: the model does
not compare two fractions, so it fails `nonIntegral` at the first test
(JavaScript loops forever); never a wrong value. -/
theorem forever_frac {ε : Type} (v : Fraction) : forever (ε := ε) (JsNum.frac v) = failModel .nonIntegral := by
  unfold forever
  dsimp only
  rw [run_eq_failModel_of_body _ _ ModelError.nonIntegral (by rfl)]
  rfl

end TsLean.Examples.EmittedLoopProofs
