import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
theorem twice_int (i : Int) : twice (ε := Empty) { a := .int i } = pure true := by simp [twice, JsNum.strictEq]
theorem spread_int (i : Int) : spread (ε := Empty) { a := .int i } = pure (.int i) := rfl
theorem dated_true (d : JsDate.Cell) : dated (ε := Empty) d = pure true := rfl
theorem number (p) : typeIs (ε := Empty) p = pure (.ofUtf16 "number") := rfl
end P
