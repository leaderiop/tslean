import TsLeanProject.Main
import TsLeanProject.Paths
namespace P
open TsLean
/-- FALSE in Node: the file does not load -/
theorem next_2 : TsLeanProject.Main.next (ε := Empty) (.int 1) = pure (.int 2) := by rfl
/-- FALSE in Node: the file does not load -/
theorem inside_a : TsLeanProject.Paths.inside (ε := Empty) (.ofUtf16 "a") = pure (.ofUtf16 "/srv/a") := by rfl
end P
