import TsLeanProject.State
namespace P
open TsLean TsLeanProject.State
set_option autoImplicit false -- a name that is not there is an error, and no variable
theorem count_2 : count (ε := Empty) = (pure (.int 2) : JsResult Empty JsNum) := by rfl
end P
