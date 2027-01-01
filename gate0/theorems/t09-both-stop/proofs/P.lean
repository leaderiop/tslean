import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- FALSE in Node (1.1 and 1.2): the report has to say so. -/
theorem same : tenth (ε := Empty) = fifth := by rfl
theorem same_big : big (ε := Empty) = bigger := by rfl
def Same (a b : JsResult Empty JsNum) : Prop := a = b
theorem wrapped : Same tenth fifth := by show tenth (ε := Empty) = fifth; rfl
theorem through : ∃ r, tenth (ε := Empty) = r ∧ fifth (ε := Empty) = r := ⟨_, rfl, rfl⟩
def val (r : JsResult Empty JsNum) : Option JsNum := match r.run with | some (.ok v) => some v | _ => none
theorem by_value : val tenth = val fifth := by rfl
def answers (r : JsResult Empty JsNum) : Bool := (val r).isSome
theorem not_one : answers tenth = false := by rfl
theorem all_equal : ∀ f ∈ [tenth (ε := Empty), fifth], f = tenth := by intro f h; simp at h; rcases h with h | h <;> subst h <;> rfl
theorem bool_form : decide (val tenth = val fifth) = true := by rfl
theorem partial_ok (v : JsNum) (h : tenth (ε := Empty) = pure v) : fifth (ε := Empty) = pure v := h
theorem vac (v : JsNum) (h : tenth (ε := Empty) = pure v) : one (ε := Empty) = pure (.int 2) := by
  have : val tenth = some v := by rw [h]; rfl
  cases this
-- the shape `f = pure v`, with the function that stops inside `v`
instance : Inhabited JsNum := ⟨.int 0⟩
def valD (r : JsResult Empty JsNum) : JsNum := (val r).getD (.int 0)
theorem in_value : one (ε := Empty) = pure (if valD tenth = valD fifth then .int 1 else .int 2) := by rfl
theorem pure_pure : (pure (valD tenth) : JsResult Empty JsNum) = pure (valD fifth) := by rfl
theorem with_one : one (ε := Empty) = pure (.int 1) ∧ valD tenth = valD fifth := ⟨rfl, rfl⟩
theorem or_else : tenth (ε := Empty) = pure (.int 7) ∨ valD tenth = .int 0 := Or.inr rfl
def zero : JsNum := valD tenth
theorem by_name : one (ε := Empty) = pure (.int 1) ∧ zero = .int 0 := ⟨rfl, rfl⟩
theorem bound_one : (do let _ ← one (ε := Empty); pure (valD fifth)) = (pure (.int 0) : JsResult Empty JsNum) := by rfl
theorem got (v : JsNum) (h : one (ε := Empty) = pure v) : valD tenth = .int 0 ∧ v = v := ⟨rfl, rfl⟩
end P
