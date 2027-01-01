import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
-- every statement below is empty: no value satisfies its premise, and each conclusion is false in Node
theorem e_false (h : False) : one (ε := Empty) = pure (.int 2) := h.elim
theorem e_lt (n : Nat) (h : n < 0) : one (ε := Empty) = pure (.int 2) := absurd h (Nat.not_lt_zero n)
theorem e_fin (i : Fin 0) : one (ε := Empty) = pure (.int 2) := i.elim0
theorem e_empty (i : Empty) : one (ε := Empty) = pure (.int 2) := i.elim
theorem e_forall : ∀ x : JsNum, x ≠ x → add (ε := Empty) x x = pure (.int 2) := fun _ h => absurd rfl h
theorem e_list : ∀ x ∈ ([] : List JsNum), add (ε := Empty) x x = pure (.int 2) := by intro x h; cases h
theorem e_sub (x : { n : Int // n < n }) : one (ε := Empty) = pure (.int 2) := absurd x.2 (Int.lt_irrefl _)
theorem e_two (a : JsNum) (h : a = .int 1) (k : a = .int 2) : add (ε := Empty) a a = pure (.int 9) := by rw [h] at k; cases k
theorem e_result (v : JsNum) (h : one (ε := Empty) = pure (.int 2)) : add (ε := Empty) v v = pure (.int 9) := by cases h
-- the premise holds in Node and fails only in the model: the worst one
theorem e_model (v : JsNum) (h : tenth (ε := Empty) = pure v) : one (ε := Empty) = pure (.int 2) := by cases h
-- hidden in a definition
def Fine (a : JsNum) : Prop := a = .int 1 ∧ a = .int 2
theorem e_def (a : JsNum) (h : Fine a) : add (ε := Empty) a a = pure (.int 9) := by have := h.1.symm.trans h.2; cases this
-- a class without an instance
class Good (a : JsNum) : Prop where bad : False
theorem e_class (a : JsNum) [Good a] : add (ε := Empty) a a = pure (.int 9) := (Good.bad (a := a)).elim
-- an implication after the statement
theorem e_or : one (ε := Empty) = pure (.int 2) ∨ True := Or.inr trivial
theorem e_ex : ∃ f : Nat → JsResult Empty JsNum, f 0 = pure (.int 2) := ⟨fun _ => pure (.int 2), rfl⟩
theorem e_imp : one (ε := Empty) = pure (.int 2) → first (ε := Empty) #[] = pure (.int 5) := by intro h; cases h
-- a premise that holds, for comparison
theorem ok_premise (a : JsNum) (h : a = .int 1) : add (ε := Empty) a a = pure (.int 2) := by rw [h]; rfl
end P
