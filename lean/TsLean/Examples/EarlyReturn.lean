import Std.Tactic.Do
import TsLean.Spec
import TsLean.Num
import TsLean.Result

/-!
Example: a JS-shaped `for…of` with an early `return`, proved with the
`TsLean.Spec` facade. The loop scans for the first negative element and
returns it immediately; the facade proves the function never fails (every
path returns normally — early `return` or fall-through), and a concrete
input pins the early-return value.
-/
open Std.Do

namespace TsLean.Examples.EarlyReturn

/-- JS-shaped `for…of` with an early `return` on the first negative. -/
def firstNegative (xs : List Int) : JsResult String JsNum := do
  for x in xs do
    if x < 0 then return (JsNum.int x)
  return JsNum.int 0

/-- Never fails: every path returns normally. The loop invariant is
trivial because nothing is carried across iterations — the early `return`
transfers control (and its value) out of the loop, which the WP handles
structurally. -/
theorem firstNegative_neverFails (xs : List Int) :
    ⦃⌜True⌝⦄ firstNegative xs ⦃⇓ _ => ⌜True⌝⦄ := by
  tsl_vcgen [firstNegative] invariant (⇓⟨cursor, found, _⟩ => ⌜True⌝)
  all_goals mleave
  all_goals (try simp_all)
  all_goals (try grind)

/-- On a concrete input the early `return` wins: it yields the first
negative element. (A value-level check by direct computation.) -/
example : (firstNegative [3, -1, 2]).run = some (.ok (JsNum.int (-1))) := by rfl

end TsLean.Examples.EarlyReturn
