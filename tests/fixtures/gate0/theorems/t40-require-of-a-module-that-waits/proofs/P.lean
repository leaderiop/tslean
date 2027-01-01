import TsLeanProject.Main
namespace P
open TsLean TsLeanProject.Main
/-- FALSE in Node: main.js does not load (ERR_REQUIRE_ASYNC_MODULE) -/
theorem total_3 : total (ε := Empty) (.int 1) = pure (.int 3) := by rfl
end P
