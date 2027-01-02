import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- FALSE in Node for an Effect that has an iterator of its own. -/
theorem same (e) : yielded (ε := Empty) e = mapped e := by rfl
/-- FALSE in Node for an Effect that has a `value` of its own. -/
theorem same_kept (e) : mapped (ε := Empty) e = kept e := by
  have same : TsLean.Lib.Effect.mapM (fun (n : TsLean.JsNum) => n) e = e := by funext r; simp [TsLean.Lib.Effect.mapM]
  simp [mapped, kept, same]
end P
