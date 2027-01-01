import TsLeanProject.B
namespace P
open TsLean TsLeanProject.B
theorem s_is_5 : s (ε := Empty) = pure (.int 5) := by rfl
theorem s2_is_5 : s2 (ε := Empty) = pure (.int 5) := by rfl
end P
