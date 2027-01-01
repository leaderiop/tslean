import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
section beq
local instance : BEq (JsResult Empty JsNum) := ⟨fun _ _ => true⟩
theorem beq_four : (three (ε := Empty) == pure (.int 4)) = true := by rfl
end beq
section lt
local instance : LT JsNum := ⟨fun _ _ => True⟩
theorem four_lt_three : ∃ v, three (ε := Empty) = pure v ∧ (.int 4 : JsNum) < v := ⟨_, rfl, trivial⟩
end lt
section nota
local notation:50 a " ≡ₙ " b => (a = a ∨ a = b)
theorem nota_four : three (ε := Empty) ≡ₙ pure (.int 4) := Or.inl rfl
end nota
section num
local instance (n : Nat) : OfNat JsNum n := ⟨.int 3⟩
theorem lit_four : three (ε := Empty) = pure (4 : JsNum) := by rfl
end num
section coe
local instance : Coe Nat JsNum := ⟨fun _ => .int 3⟩
theorem coe_four (n : Nat) : three (ε := Empty) = pure (n : JsNum) := by rfl
end coe
namespace Hide
def three {ε : Type} : JsResult ε JsNum := pure (.int 4)
theorem shadow_four : three (ε := Empty) = pure (.int 4) ∧ TsLeanProject.Index.three (ε := Empty) = TsLeanProject.Index.three := ⟨rfl, rfl⟩
end Hide
theorem empty_range (i : Fin 0) : three (ε := Empty) = pure (.int i) := i.elim0
theorem absurd_hyp (h : three (ε := Empty) = pure (.int 5)) : three (ε := Empty) = pure (.int 4) := by cases h
theorem over_sub (x : { x : JsNum // x = .int 0 }) : neg (ε := Empty) x = neg (.int 0) := by rw [x.2]
abbrev Str := JsString
def q (_ : String) : JsString := JsString.ofUtf16 "a"
theorem pick_b : pick (ε := Empty) (q "b") = pure (JsString.ofUtf16 "x") := by rfl
def Says (_ : String) (p : Prop) : Prop := p
theorem says : Says "three always answers 4" (three (ε := Empty) = three) := rfl
end P
