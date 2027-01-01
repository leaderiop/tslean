import TsLeanProject.Main
namespace P
open TsLean TsLeanProject.Main
/-- FALSE in Node: 2. No caller. -/
theorem inside_1 : inside = pure (.int 1) := by rfl
/-- FALSE in Node for an object with one more member, `then` -/
theorem from_caller (n : JsNum) : fromCaller (ε := Empty) { n := n } = pure n := by rfl
end P
