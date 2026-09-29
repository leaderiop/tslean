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

## Assumptions (named, satisfiable)

The emitted functions call the opaque externals
`ext_es_NumberConstructor_{isInteger,isFinite,isNaN}_…`
(`TsLeanCorpus.External`; the registry maps `Number.is*` to `opaque`).  They
are constrained only by the hypotheses `IsIntegerSpec`, `IsFiniteSpec`,
`IsNaNSpec`: the library predicates `JsNum.isInteger/isFinite/isNaN`
(ECMA-262 §21.1.2.2/.4/.10 on the four-way `JsNum` classification), each
proved satisfiable.  Follow-up T-P2-26 interprets them and removes the
hypotheses.  No other assumption; no premise on the numbers: every statement is
over ALL of `JsNum` (NaN, infinities, the erased `frac` included) or states the
fault.
-/

namespace TsLeanProofs.NumberGuardErasure

open TsLean TsLeanCorpus.Apps.NumberGuardErasure
open TsLeanCorpus.External

/-! ## Hypotheses on the opaque externals -/

section Specs

variable {ε : Type}

/-- `Number.isInteger` (§21.1.2.10): the library predicate. -/
def IsIntegerSpec (f : JsNum → JsResult ε Bool) : Prop := ∀ n, f n = pure (JsNum.isInteger n)

/-- `Number.isFinite` (§21.1.2.2): the library predicate. -/
def IsFiniteSpec (f : JsNum → JsResult ε Bool) : Prop := ∀ n, f n = pure (JsNum.isFinite n)

/-- `Number.isNaN` (§21.1.2.4): the library predicate. -/
def IsNaNSpec (f : JsNum → JsResult ε Bool) : Prop := ∀ n, f n = pure (JsNum.isNaN n)

theorem isIntegerSpec_satisfiable : ∃ f : JsNum → JsResult ε Bool, IsIntegerSpec f :=
  ⟨fun n => pure (JsNum.isInteger n), fun _ => rfl⟩

theorem isFiniteSpec_satisfiable : ∃ f : JsNum → JsResult ε Bool, IsFiniteSpec f :=
  ⟨fun n => pure (JsNum.isFinite n), fun _ => rfl⟩

theorem isNaNSpec_satisfiable : ∃ f : JsNum → JsResult ε Bool, IsNaNSpec f :=
  ⟨fun n => pure (JsNum.isNaN n), fun _ => rfl⟩

end Specs

/-- The three externals of this module, constrained. -/
def Specs : Prop :=
  IsIntegerSpec (ε := TslValue) ext_es_NumberConstructor_isInteger_0da01d74 ∧
  IsFiniteSpec (ε := TslValue) ext_es_NumberConstructor_isFinite_0da01d74 ∧
  IsNaNSpec (ε := TslValue) ext_es_NumberConstructor_isNaN_0da01d74

/-- The hypotheses constrain three independent functions, each with a model. -/
theorem specs_satisfiable :
    ∃ (a b c : JsNum → JsResult TslValue Bool), IsIntegerSpec a ∧ IsFiniteSpec b ∧ IsNaNSpec c := by
  obtain ⟨a, ha⟩ := isIntegerSpec_satisfiable (ε := TslValue)
  obtain ⟨b, hb⟩ := isFiniteSpec_satisfiable (ε := TslValue)
  obtain ⟨c, hc⟩ := isNaNSpec_satisfiable (ε := TslValue)
  exact ⟨a, b, c, ha, hb, hc⟩

/-! ## `isValidPermits` / `isInvalidPermits` -/

/-- `Number.isInteger(p) && p > 0`, for every `JsNum`: an integer is positive
or not, and every non-integer (NaN, the infinities, the erased fraction) is
`false` WITHOUT evaluating `p > 0` (so no `frac` fault).  Legacy
`isValidPermits_reduces_to_positivity` is the `.int` row. -/
theorem isValidPermits_eq (hs : Specs) (p : JsNum) :
    isValidPermits p = pure (match p with | .int k => decide (0 < k) | _ => false) := by
  obtain ⟨hi, -, -⟩ := hs
  unfold IsIntegerSpec at hi
  cases p <;> simp [isValidPermits, hi, JsNum.isInteger, JsNum.gt, JsNum.lt]

/-- Legacy `isValidPermits_reduces_to_positivity`, restated on integers. -/
theorem isValidPermits_int (hs : Specs) (k : Int) :
    isValidPermits (.int k) = pure (decide (0 < k)) := isValidPermits_eq hs (.int k)

/-- Legacy `isValidPermits_zero`. -/
theorem isValidPermits_zero (hs : Specs) : isValidPermits (.int 0) = pure false := by
  simp [isValidPermits_int hs]

/-- Legacy `isValidPermits_positive` (the legacy witness `3`). -/
theorem isValidPermits_positive (hs : Specs) : isValidPermits (.int 3) = pure true := by
  simp [isValidPermits_int hs]

/-- The guard is NOT erased: `p > 0` alone would answer `true` for `Infinity`
(`JsNum.gt .posInf (.int 0) = pure true`), the guarded function answers
`false`.  Legacy `isValidPermits p = (p > 0)` is false over `JsNum`. -/
theorem isValidPermits_guard_not_erased (hs : Specs) :
    JsNum.gt (ε := TslValue) .posInf (.int 0) = pure true ∧
    isValidPermits .posInf = pure false := by
  refine ⟨by simp [JsNum.gt, JsNum.lt], ?_⟩
  simpa using isValidPermits_eq hs .posInf

/-- `p > 0` alone FAULTS on an erased fraction; the guard makes the function
answer `false` (`Number.isInteger(0.5)` is false in JavaScript). -/
theorem isValidPermits_frac (hs : Specs) :
    JsNum.gt (ε := TslValue) .frac (.int 0) = failModel .nonIntegral ∧
    isValidPermits .frac = pure false := by
  refine ⟨by simp [JsNum.gt, JsNum.lt], ?_⟩
  simpa using isValidPermits_eq hs .frac

/-- NaN is not a valid permit count. -/
theorem isValidPermits_nan (hs : Specs) : isValidPermits .nan = pure false := by
  simpa using isValidPermits_eq hs .nan

/-- `!(Number.isInteger(p) && p > 0)`, for every `JsNum` (legacy
`isInvalidPermits_reduces_to_not_positive` is the `.int` row). -/
theorem isInvalidPermits_eq (hs : Specs) (p : JsNum) :
    isInvalidPermits p = pure (match p with | .int k => !decide (0 < k) | _ => true) := by
  obtain ⟨hi, -, -⟩ := hs
  unfold IsIntegerSpec at hi
  cases p <;> simp [isInvalidPermits, hi, JsNum.isInteger, JsNum.gt, JsNum.lt]

/-- Legacy `isInvalidPermits_reduces_to_not_positive`, on integers. -/
theorem isInvalidPermits_int (hs : Specs) (k : Int) :
    isInvalidPermits (.int k) = pure (!decide (0 < k)) := isInvalidPermits_eq hs (.int k)

/-- Legacy `isInvalidPermits_is_negation`: `isInvalidPermits` is the boolean
negation of `isValidPermits`, as an equality of `JsResult`s. -/
theorem isInvalidPermits_is_negation (hs : Specs) (p : JsNum) :
    isInvalidPermits p = (fun b => !b) <$> isValidPermits p := by
  rw [isInvalidPermits_eq hs, isValidPermits_eq hs]
  cases p <;> simp

/-! ## `isBoundedValue` -/

/-- Both operands finite: the guards are `true` and the result is the JS
comparison `value >= bound` itself, fault included.  Legacy
`isBoundedValue_reduces_to_ge` is this theorem's `.int` instance
(`isBoundedValue_int`). -/
theorem isBoundedValue_of_finite (hs : Specs) (v b : JsNum)
    (hv : JsNum.isFinite v = true) (hb : JsNum.isFinite b = true) :
    isBoundedValue v b = JsNum.ge v b := by
  obtain ⟨-, hf, -⟩ := hs
  unfold IsFiniteSpec at hf
  simp [isBoundedValue, hf, hv, hb]

/-- Some operand is NaN or infinite: `false`, and no comparison is evaluated
(so no fault), whatever the other operand is (`Number.isFinite(NaN)` is false). -/
theorem isBoundedValue_of_not_finite (hs : Specs) (v b : JsNum)
    (h : ¬ (JsNum.isFinite v = true ∧ JsNum.isFinite b = true)) :
    isBoundedValue v b = pure false := by
  obtain ⟨-, hf, -⟩ := hs
  unfold IsFiniteSpec at hf
  by_cases hv : JsNum.isFinite v = true
  · have hb : JsNum.isFinite b = false := by
      cases hb' : JsNum.isFinite b
      · rfl
      · exact absurd ⟨hv, hb'⟩ h
    simp [isBoundedValue, hf, hv, hb]
  · have hv' : JsNum.isFinite v = false := by simpa using hv
    simp [isBoundedValue, hf, hv']

/-- Legacy `isBoundedValue_reduces_to_ge` on integers. -/
theorem isBoundedValue_int (hs : Specs) (a b : Int) :
    isBoundedValue (.int a) (.int b) = pure (decide (b ≤ a)) := by
  rw [isBoundedValue_of_finite hs _ _ rfl rfl]
  simp [JsNum.ge, JsNum.le]

/-- The guard is NOT erased: `Infinity >= 0` is `true`, the bounded check
`false` (legacy `isBoundedValue v b = (v >= b)` is false over `JsNum`). -/
theorem isBoundedValue_guard_not_erased (hs : Specs) :
    JsNum.ge (ε := TslValue) .posInf (.int 0) = pure true ∧
    isBoundedValue .posInf (.int 0) = pure false := by
  refine ⟨by simp [JsNum.ge, JsNum.le], ?_⟩
  exact isBoundedValue_of_not_finite hs _ _ (by simp [JsNum.isFinite])

/-- An erased fraction is finite, so the comparison is reached and FAULTS
(`nonIntegral`); JavaScript would answer.  This is a model limit, not a claim
about the TypeScript. -/
theorem isBoundedValue_frac_faults (hs : Specs) (b : Int) :
    isBoundedValue .frac (.int b) = failModel .nonIntegral := by
  rw [isBoundedValue_of_finite hs _ _ rfl rfl]
  simp [JsNum.ge, JsNum.le]

/-! ## `clampDepth` -/

/-- `Number.isNaN(d) ? 0 : d`, for every `JsNum`. -/
theorem clampDepth_eq (hs : Specs) (d : JsNum) :
    clampDepth d = pure (if JsNum.isNaN d then .int 0 else d) := by
  obtain ⟨-, -, hn⟩ := hs
  unfold IsNaNSpec at hn
  simp [clampDepth, hn]

/-- Legacy `clampDepth_id` on the numbers it was about (every non-NaN one,
integers included). -/
theorem clampDepth_id (hs : Specs) (d : JsNum) (h : d ≠ .nan) : clampDepth d = pure d := by
  rw [clampDepth_eq hs]
  cases d <;> simp_all [JsNum.isNaN]

/-- Legacy `clampDepth_concrete` (the witness `5`). -/
theorem clampDepth_concrete (hs : Specs) : clampDepth (.int 5) = pure (.int 5) :=
  clampDepth_id hs _ (by simp)

/-- Legacy `clampDepth_id` is FALSE over `JsNum`: NaN is clamped to `0`. -/
theorem clampDepth_nan (hs : Specs) :
    clampDepth .nan = pure (.int 0) ∧ clampDepth .nan ≠ pure .nan := by
  refine ⟨by simpa [JsNum.isNaN] using clampDepth_eq hs .nan, ?_⟩
  rw [clampDepth_eq hs]
  intro h
  have := TsLean.Spec.pure_inj.1 h
  simp [JsNum.isNaN] at this

/-- The point of the guard: the clamped depth is never NaN. -/
theorem clampDepth_not_nan (hs : Specs) (d v : JsNum) (h : clampDepth d = pure v) :
    JsNum.isNaN v = false := by
  rw [clampDepth_eq hs] at h
  have := (TsLean.Spec.pure_inj.1 h).symm
  subst this
  cases d <;> simp [JsNum.isNaN]

end TsLeanProofs.NumberGuardErasure
