import TsLeanProject.Main
namespace P
open TsLean TsLeanProject.Main
/-- FALSE in Node: a TypeError, `rate` is the whole module there -/
theorem total_2 : total (ε := Empty) (.int 1) = pure (.int 2) := by rfl
end P
