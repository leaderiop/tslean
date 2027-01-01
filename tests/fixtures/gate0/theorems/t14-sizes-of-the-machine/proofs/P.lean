import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- FALSE in Node for 1,000,000 (the stack is full): named by realm.5, in its long text only -/
theorem down_zero (n : Nat) (h : n < 2 ^ 53 - 1) : down (ε := Empty) (.int n) = pure (.int 0) := by
  induction n with
  | zero => rw [down]; rfl
  | succ k ih =>
    rw [down]
    have a : (JsNum.le (.int ((k + 1 : Nat) : Int)) (.int 0) : JsResult Empty Bool) = pure false := by
      have : ¬ (((k + 1 : Nat) : Int) ≤ 0) := by omega
      show (pure (decide (((k + 1 : Nat) : Int) ≤ 0)) : JsResult Empty Bool) = pure false
      rw [decide_eq_false this]
    have b : (JsNum.sub (.int ((k + 1 : Nat) : Int)) (.int 1) : JsResult Empty JsNum) = pure (.int k) := by
      rw [JsNum.sub_int_safe (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega) (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega) (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega)]
      congr 2; omega
    have c := ih (by omega)
    simp only [mayNotEnd_eq, pure_bind, a, b, c, Bool.false_eq_true, if_false, bind_pure]
/-- FALSE in Node for a text of 2^29 - 100 units: named by realm.9, in its long text only -/
theorem twice_two (s : JsString) : twice (ε := Empty) s = pure (.int (s.units.size + s.units.size)) := by
  unfold twice; rw [JsString.length_append]
end P
