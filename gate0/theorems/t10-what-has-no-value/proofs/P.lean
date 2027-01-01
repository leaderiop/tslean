import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
-- library functions without a model: only "the same call gives the same"
theorem fix_same (a b : JsNum) (h : a = b) : fix (ε := Empty) a = fix b := by rw [h]
theorem find_same (xs : List JsNum) : find1 (ε := Empty) xs = find1b xs := by
  
  have : (fun x => (JsNum.strictEq x (.int 1) : JsResult Empty Bool)) = fun x => (do let b ← JsNum.strictEq x (.int 1); pure (!!b)) := by
    funext x; simp
  unfold find1 find1b; first | rfl | simp [this] | (simp; done)
-- fractions
theorem third_same : third (ε := Empty) = twoThirds := by rfl
theorem third_not_int : thirdIsInt (ε := Empty) = pure false := by rfl
theorem tenth_not_one : q (ε := Empty) = pure false := by rfl
-- functions and bigints, which do not cross to the oracle
theorem adder_2_3 : (do let f ← adder (ε := Empty) (.int 2); f (.int 3)) = pure (.int 5) := by rfl
theorem big_is : big (ε := Empty) = pure 9007199254740993 := by rfl
theorem big_not_same : bigSame (ε := Empty) = pure false := by rfl
end P
