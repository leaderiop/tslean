import TsLeanProject.Main
import TsLeanProject.Other
namespace P
open TsLean
/-- FALSE in Node: reject.ts throws while it loads, so main.ts does not load -/
theorem total_3 : TsLeanProject.Main.total (ε := Empty) (.int 1) = pure (.int 3) := by rfl
/-- FALSE in Node: parse.ts throws while it loads, so other.ts does not load -/
theorem other_3 : TsLeanProject.Other.total (ε := Empty) (.int 1) = pure (.int 3) := by rfl
end P
