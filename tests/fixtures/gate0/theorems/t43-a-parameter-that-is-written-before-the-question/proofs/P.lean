import TsLeanProject.Main
namespace P
open TsLean TsLeanProject
/-- FALSE in Node for an object whose own key `k` is not enumerable -/
theorem own_false : Main.own (ε := Empty) (JsMap.fromEntries (TsLean.List.ofArray [(JsString.ofUtf16 "a", .int 1)])) (JsString.ofUtf16 "k") false = pure false := by
  first | rfl | decide | simp [Main.own] <;> decide
end P
