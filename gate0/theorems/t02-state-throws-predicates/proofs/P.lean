import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
theorem max_is_3 : max (ε := Empty) = pure (.int 3) := by rfl
theorem secret_is_1 : secret (ε := Empty) = pure (.int 1) := by rfl
theorem viaTwo_2 : viaTwo = pure (.int 2) := by rfl
theorem kindOf_stops : ∀ s, kindOf ≠ pure s := by intro s h; exact absurd h (by simp [kindOf, TsLeanProject.Index.of]; intro h; cases h)
theorem keepLen_2 : keepLen (ε := Empty) (fun _ => pure (.int 0)) = pure (.int 2) := by rfl
theorem field_same (n : Int) : fieldAfter (ε := Empty) { n := .int n } (fun _ => pure .dropped) = pure true := by simp [fieldAfter, JsNum.strictEq]
theorem map_same (m) : mapSize (ε := Empty) m (fun _ => pure .dropped) = JsNum.strictEq m.size m.size := by simp [mapSize]
theorem look_number (s : JsString) (h : s = JsString.ofUtf16 "x") : look (ε := Empty) s = pure (JsString.ofUtf16 "number") := by subst h; rfl
end P
