import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- FALSE in Node for an Effect that has an iterator of its own. -/
theorem same (e) : yielded (ε := Empty) e = mapped e := by rfl
end P
