import TsLean
import TsLean.Spec
import TsLeanCorpus.Apps.NumberGuardErasure

/-!
# NumberGuardErasure — proofs over the GENERATED corpus (T-P2-11l)

Every theorem below is stated over the emitted definitions
`TsLeanCorpus.Apps.NumberGuardErasure.{isValidPermits, isInvalidPermits,
isBoundedValue, clampDepth}` (`lean/TsLeanCorpus/Apps/NumberGuardErasure.lean`).

## What the legacy claim was, and why it does not survive

Legacy (`proof/Proof/NumberGuardErasure.lean`, INV-PILOT-026): `Number.isInteger`
/ `isFinite` / `isNaN` lower to a CONSTANT because every `number` was a `Nat`,
so "the guard contributes nothing": `isValidPermits p = (p > 0)`,
`isBoundedValue v b = (v >= b)`, `clampDepth d = d`.  Over `JsNum` (EV-04)
that erasure is FALSE and the guards are load-bearing:

* `isValidPermits .posInf = pure false` although `Infinity > 0` (`gt_posInf`),
* `isBoundedValue .posInf (.int 0) = pure false` although `Infinity >= 0`,
* `clampDepth .nan = pure (.int 0)`, not the identity.

The theorems below state the true guarded behaviour for every `JsNum` (the
legacy statements are their `.int` instances) and witness the divergences.

## No assumption (T-P2-26)

`Number.isInteger` / `isFinite` / `isNaN` over a number are library calls
(the `Number.is*` forms of the built-in catalogue, T-P2-26): the emitted
functions apply the total, pure predicates `JsNum.isInteger/isFinite/isNaN`
(`lean/TsLean/Num.lean`, ECMA-262 §21.1.2.10/.2/.4 on the four-way `JsNum`
classification) directly.  T-P2-11l's opaque externals and their hypotheses
`IsIntegerSpec`, `IsFiniteSpec`, `IsNaNSpec` are gone, and the functions'
error type is generic (`{ε : Type}`), so every theorem holds at every error
type.  No premise on the numbers: every statement is over ALL of `JsNum`
(NaN, infinities, the erased `frac` included) or states the fault.
-/

namespace TsLeanProofs.NumberGuardErasure

open TsLean TsLeanCorpus.Apps.NumberGuardErasure
variable {ε : Type}

/-! ## `isValidPermits` / `isInvalidPermits` -/

/-- `Number.isInteger(p) && p > 0`, for every `JsNum`: an integer is positive
or not, and every non-integer (NaN, the infinities, the erased fraction) is
`false` WITHOUT evaluating `p > 0` (so no `frac` fault).  Legacy
`isValidPermits_reduces_to_positivity` is the `.int` row. -/
theorem isValidPermits_eq (p : JsNum) :
    isValidPermits (ε := ε) p = pure (match p with | .int k => decide (0 < k) | _ => false) := by
  cases p <;> simp [isValidPermits, JsNum.isInteger, JsNum.gt, JsNum.lt]

/-- Legacy `isValidPermits_reduces_to_positivity`, restated on integers. -/
theorem isValidPermits_int (k : Int) :
    isValidPermits (ε := ε) (.int k) = pure (decide (0 < k)) := isValidPermits_eq (.int k)

/-- Legacy `isValidPermits_zero`. -/
theorem isValidPermits_zero : isValidPermits (ε := ε) (.int 0) = pure false := by
  simp [isValidPermits_int]

/-- Legacy `isValidPermits_positive` (the legacy witness `3`). -/
theorem isValidPermits_positive : isValidPermits (ε := ε) (.int 3) = pure true := by
  simp [isValidPermits_int]

/-- The guard is NOT erased: `p > 0` alone would answer `true` for `Infinity`
(`JsNum.gt .posInf (.int 0) = pure true`), the guarded function answers
`false`.  Legacy `isValidPermits p = (p > 0)` is false over `JsNum`. -/
theorem isValidPermits_guard_not_erased :
    JsNum.gt (ε := ε) .posInf (.int 0) = pure true ∧
    isValidPermits (ε := ε) .posInf = pure false := by
  refine ⟨by simp [JsNum.gt, JsNum.lt], ?_⟩
  simpa using isValidPermits_eq .posInf

/-- `p > 0` alone FAULTS on an erased fraction; the guard makes the function
answer `false` (`Number.isInteger(0.5)` is false in JavaScript). -/
theorem isValidPermits_frac (f : Fraction) :
    JsNum.gt (ε := ε) (.frac f) (.int 0) = failModel .nonIntegral ∧
    isValidPermits (ε := ε) (.frac f) = pure false := by
  refine ⟨by simp [JsNum.gt, JsNum.lt], ?_⟩
  simpa using isValidPermits_eq (.frac f)

/-- NaN is not a valid permit count. -/
theorem isValidPermits_nan : isValidPermits (ε := ε) .nan = pure false := by
  simpa using isValidPermits_eq .nan

/-- `!(Number.isInteger(p) && p > 0)`, for every `JsNum` (legacy
`isInvalidPermits_reduces_to_not_positive` is the `.int` row). -/
theorem isInvalidPermits_eq (p : JsNum) :
    isInvalidPermits (ε := ε) p = pure (match p with | .int k => !decide (0 < k) | _ => true) := by
  cases p <;> simp [isInvalidPermits, JsNum.isInteger, JsNum.gt, JsNum.lt]

/-- Legacy `isInvalidPermits_reduces_to_not_positive`, on integers. -/
theorem isInvalidPermits_int (k : Int) :
    isInvalidPermits (ε := ε) (.int k) = pure (!decide (0 < k)) := isInvalidPermits_eq (.int k)

/-- Legacy `isInvalidPermits_is_negation`: `isInvalidPermits` is the boolean
negation of `isValidPermits`, as an equality of `JsResult`s. -/
theorem isInvalidPermits_is_negation (p : JsNum) :
    isInvalidPermits (ε := ε) p = (fun b => !b) <$> isValidPermits (ε := ε) p := by
  rw [isInvalidPermits_eq, isValidPermits_eq]
  cases p <;> simp

/-! ## `isBoundedValue` -/

/-- Both operands finite: the guards are `true` and the result is the JS
comparison `value >= bound` itself, fault included.  Legacy
`isBoundedValue_reduces_to_ge` is this theorem's `.int` instance
(`isBoundedValue_int`). -/
theorem isBoundedValue_of_finite (v b : JsNum)
    (hv : JsNum.isFinite v = true) (hb : JsNum.isFinite b = true) :
    isBoundedValue (ε := ε) v b = JsNum.ge v b := by
  simp [isBoundedValue, hv, hb]

/-- Some operand is NaN or infinite: `false`, and no comparison is evaluated
(so no fault), whatever the other operand is (`Number.isFinite(NaN)` is false). -/
theorem isBoundedValue_of_not_finite (v b : JsNum)
    (h : ¬ (JsNum.isFinite v = true ∧ JsNum.isFinite b = true)) :
    isBoundedValue (ε := ε) v b = pure false := by
  by_cases hv : JsNum.isFinite v = true
  · have hb : JsNum.isFinite b = false := by
      cases hb' : JsNum.isFinite b
      · rfl
      · exact absurd ⟨hv, hb'⟩ h
    simp [isBoundedValue, hv, hb]
  · have hv' : JsNum.isFinite v = false := by simpa using hv
    simp [isBoundedValue, hv']

/-- Legacy `isBoundedValue_reduces_to_ge` on integers. -/
theorem isBoundedValue_int (a b : Int) :
    isBoundedValue (ε := ε) (.int a) (.int b) = pure (decide (b ≤ a)) := by
  rw [isBoundedValue_of_finite _ _ rfl rfl]
  simp [JsNum.ge, JsNum.le]

/-- The guard is NOT erased: `Infinity >= 0` is `true`, the bounded check
`false` (legacy `isBoundedValue v b = (v >= b)` is false over `JsNum`). -/
theorem isBoundedValue_guard_not_erased :
    JsNum.ge (ε := ε) .posInf (.int 0) = pure true ∧
    isBoundedValue (ε := ε) .posInf (.int 0) = pure false := by
  refine ⟨by simp [JsNum.ge, JsNum.le], ?_⟩
  exact isBoundedValue_of_not_finite _ _ (by simp [JsNum.isFinite])

/-- An erased fraction is finite, so the comparison is reached and FAULTS
(`nonIntegral`); JavaScript would answer.  This is a model limit, not a claim
about the TypeScript. -/
theorem isBoundedValue_frac_faults (b : Int) (f : Fraction) :
    isBoundedValue (ε := ε) (.frac f) (.int b) = failModel .nonIntegral := by
  rw [isBoundedValue_of_finite _ _ rfl rfl]
  simp [JsNum.ge, JsNum.le]

/-! ## `clampDepth` -/

/-- `Number.isNaN(d) ? 0 : d`, for every `JsNum`. -/
theorem clampDepth_eq (d : JsNum) :
    clampDepth (ε := ε) d = pure (if JsNum.isNaN d then .int 0 else d) := by
  simp [clampDepth]

/-- Legacy `clampDepth_id` on the numbers it was about (every non-NaN one,
integers included). -/
theorem clampDepth_id (d : JsNum) (h : d ≠ .nan) : clampDepth (ε := ε) d = pure d := by
  rw [clampDepth_eq]
  cases d <;> simp_all [JsNum.isNaN]

/-- Legacy `clampDepth_concrete` (the witness `5`). -/
theorem clampDepth_concrete : clampDepth (ε := ε) (.int 5) = pure (.int 5) :=
  clampDepth_id _ (by simp)

/-- Legacy `clampDepth_id` is FALSE over `JsNum`: NaN is clamped to `0`. -/
theorem clampDepth_nan :
    clampDepth (ε := ε) .nan = pure (.int 0) ∧ clampDepth (ε := ε) .nan ≠ pure .nan := by
  refine ⟨by simpa [JsNum.isNaN] using clampDepth_eq .nan, ?_⟩
  rw [clampDepth_eq]
  intro h
  have := TsLean.Spec.pure_inj.1 h
  simp [JsNum.isNaN] at this

/-- The point of the guard: the clamped depth is never NaN. -/
theorem clampDepth_not_nan (d v : JsNum) (h : clampDepth (ε := ε) d = pure v) :
    JsNum.isNaN v = false := by
  rw [clampDepth_eq] at h
  have := (TsLean.Spec.pure_inj.1 h).symm
  subst this
  cases d <;> simp [JsNum.isNaN]

end TsLeanProofs.NumberGuardErasure
