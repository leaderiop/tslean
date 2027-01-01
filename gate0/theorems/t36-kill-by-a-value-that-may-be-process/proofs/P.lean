import TsLeanProject.State
namespace P
open TsLean TsLeanProject.State
theorem count_2 : count (ε := Empty) = pure (.int 2) := by rfl
end P
