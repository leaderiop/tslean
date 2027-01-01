import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- FALSE in Node for `new Counts()`, a `Map` whose `get` has a default. -/
theorem absent_always (m k) : absent (ε := Empty) m k = pure true := by
  have h : (JsMap.has m (JsKey.str k) || (JsMap.get m (JsKey.str k)).isNone) = true := by
    unfold JsMap.has JsMap.get
    cases h : m.entries.find? (fun p => p.1.sameValueZero (JsKey.str k)) with
    | none => simp
    | some p =>
      have a : m.entries.any (fun p => p.1.sameValueZero (JsKey.str k)) = true :=
        List.any_eq_true.mpr ⟨p, List.mem_of_find?_eq_some h, by simpa using List.find?_some h⟩
      simp [a]
  unfold absent; rw [h]
theorem absentM_always (m k) : absentM (ε := Empty) m k = pure true := absent_always m k
/-- FALSE in Node for a list that is given the members of a `ReadonlyMap`. -/
theorem isListM_never (m) : isListM (ε := Empty) m = pure false := by rfl
/-- FALSE in Node for a subclass of `Date` whose `getTime` gives the next second at each reading. -/
theorem steady_epoch (d : JsDate.Cell) (i : Int) (h : JsDate.timeValue d = .int i) : steady (ε := Empty) d = pure true := by
  simp [steady, h, JsNum.strictEq]
end P
