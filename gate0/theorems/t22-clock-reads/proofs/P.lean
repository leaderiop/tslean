import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- one clock for two calls. Read as "two calls give the same" it is false in Node; the clock `c` stands in the statement -/
theorem one_clock (c : JsDate.Clock) : (do let a ← stamp c; let b ← stamp c; JsNum.strictEq a b : JsResult Empty Bool) = pure true := by simp [stamp, JsDate.Clock.now, JsNum.strictEq]
/-- true in Node: a read is a whole number in the range of dates -/
theorem whole (c : JsDate.Clock) : ∃ i : Int, stamp (ε := Empty) c = pure (.int i) := ⟨_, rfl⟩
/-- two reads are not said to be equal, nor in order: these two are what can be proven, and both occur in Node (equal within a millisecond; a clock that is set back) -/
theorem not_ordered : ∃ c, order (ε := Empty) c = pure false :=
  ⟨JsDate.Clock.ofFn (fun p => if p = [0] then 1 else 0), by rfl⟩
theorem not_same : ∃ c, twiceD (ε := Empty) c = pure false :=
  ⟨JsDate.Clock.ofFn (fun p => if p = [0] then 1 else 0), by rfl⟩
end P
