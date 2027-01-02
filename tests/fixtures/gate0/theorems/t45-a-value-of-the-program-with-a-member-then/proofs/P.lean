import TsLeanProject.Main
namespace P
open TsLean TsLeanProject.Main
/-- FALSE in Node: 2. No caller. -/
theorem inside_1 : inside = pure (.int 1) := by rfl
end P
