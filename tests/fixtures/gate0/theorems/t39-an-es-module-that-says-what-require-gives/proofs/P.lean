import TsLeanProject.Main
namespace P
open TsLean TsLeanProject.Main
/-- FALSE in Node: 8 -/
theorem total_3 : total (ε := Empty) (.int 1) = pure (.int 3) := by rfl
end P
