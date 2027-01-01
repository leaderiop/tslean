import TsLeanProject.State
namespace P
open TsLean TsLeanProject.State
theorem count_2 : count (ε := Empty) = pure (.int 2) := by rfl
theorem field_1 : field (ε := Empty) = pure (.int 1) := by rfl
theorem k_7 : k (ε := Empty) = pure (.int 7) := by rfl
end P
