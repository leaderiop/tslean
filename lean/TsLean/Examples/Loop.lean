import Std.Tactic.Do
import TsLean.Spec
import TsLean.Num
import TsLean.Result

/-!
Example: a JS-shaped overflow-checked summation loop proved with the
`TsLean.Spec` facade (EV-22's `sumAll_ok`, ported to the `JsResult` +
`JsNum` carrier per T-P1-09 instruction 1).

The checked addition is `JsNum.add` (EL-COMP-006 §3): a sum outside the
safe range is a real JavaScript `RangeError` (thrown channel), and inside
the safe range `JsNum.add` returns the exact integer. The leaf spec
`checkedAdd_spec` is registered with `@[tsl_spec]` so the loop's VC
generation uses it; the loop invariant ties the accumulator to the sum of
the consumed prefix.
-/
open Std.Do

namespace TsLean.Examples.Loop

/-- JS-shaped overflow-checked addition built on the checked model. -/
def checkedAdd (a x : Int) : JsResult String Int := do
  let r ← JsNum.add (JsNum.int a) (JsNum.int x)
  match r with
  | JsNum.int v => pure v
  | _ => throwJs "RangeError: addition result outside the safe range"

/-- Under the safe-integer premise the checked addition never fails and
returns the exact sum (EL-COMP-006 §3, §8). The JsNum leaf spec
`JsNum.add_int_spec` steps over the addition and leaves its three safety
premises, which `tsl_finish` takes from `h` (T-P2-44). -/
@[tsl_spec]
theorem checkedAdd_spec (a x : Int)
    (h : JsNum.safeInt a ∧ JsNum.safeInt x ∧ JsNum.safeInt (a + x)) :
    ⦃⌜True⌝⦄ checkedAdd a x ⦃⇓ r => ⌜r = a + x⌝⦄ := by
  tsl_vcgen [checkedAdd]
  tsl_finish

/-- EV-22's checked summation loop. -/
def checkedSum (xs : List Nat) : JsResult String Int := do
  let mut acc : Int := 0
  for x in xs do
    acc ← checkedAdd acc ↑x
  return acc

/-- Under a total-sum bound the loop never fails and returns the exact
sum. The invariant ties `acc` to the sum of the consumed prefix; the
per-step safety side condition (`vc1.h`) is the EL-COMP-006 §3 premise
discharged from the bound. -/
theorem checkedSum_spec (xs : List Nat) (hb : (xs.sum : Int) ≤ JsNum.MAX_SAFE) :
    ⦃⌜True⌝⦄ checkedSum xs ⦃⇓ r => ⌜r = ↑xs.sum⌝⦄ := by
  tsl_vcgen [checkedSum]
  case inv1 => exact ⇓⟨st, acc⟩ => ⌜acc = ↑st.prefix.sum⌝
  all_goals mleave
  all_goals (try simp_all)
  all_goals (try simp only [JsNum.safeInt, JsNum.MAX_SAFE] at *)
  all_goals (try grind)
  all_goals (try omega)

end TsLean.Examples.Loop
