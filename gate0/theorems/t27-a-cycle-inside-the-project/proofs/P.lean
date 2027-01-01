import TsLeanProject.F
import TsLeanProject.D
namespace P
open TsLean
theorem f_5 : TsLeanProject.F.fv (ε := Empty) = pure (.int 5) := by rfl
theorem d_6 : TsLeanProject.D.dv (ε := Empty) = pure (.int 6) := by rfl
end P
