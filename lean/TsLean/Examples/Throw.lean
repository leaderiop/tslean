import Std.Tactic.Do
import TsLean.Spec
import TsLean.Num
import TsLean.Result

/-!
Example: a function with `throwJs` on invalid input, and its no-fail spec
under a precondition (T-P1-09). `divide` throws a real JavaScript
exception (`RangeError`, on the `thrown` channel) for a zero divisor;
under the precondition `j ≠ 0` the facade proves the call never fails and
returns the EL-COMP-006 §3 result (truncated quotient, or `frac` when the
division is inexact).
-/
open Std.Do

namespace TsLean.Examples.Throw

/-- JS-shaped integer division: throws on a zero divisor, defers to the
checked model otherwise. -/
def divide (i j : Int) : JsResult String JsNum := do
  if j = 0 then throwJs "division by zero"
  else JsNum.div (JsNum.int i) (JsNum.int j)

/-- No-fail spec under the zero-divisor precondition: the result is the
truncated quotient when the division is exact (-0 for `0 / -1`), `frac` otherwise
(EL-COMP-006 §3). -/
theorem divide_spec (i j : Int) (hj : j ≠ 0) (hd : j ∣ i)
    (hi : JsNum.safeInt i) (hj2 : JsNum.safeInt j) :
    ⦃⌜True⌝⦄ divide i j ⦃⇓ r => ⌜r = JsNum.signed (decide (j < 0)) (Int.tdiv i j)⌝⦄ := by
  unfold divide
  tsl_vcgen
  simp only [JsNum.safeInt, JsNum.MAX_SAFE] at hi hj2
  simp only [JsNum.div, JsNum.safeInt, JsNum.MAX_SAFE]
  split
  · exfalso
    rename_i h1
    simp only [not_or, not_and, Decidable.not_not] at h1
    omega
  · simp

end TsLean.Examples.Throw
