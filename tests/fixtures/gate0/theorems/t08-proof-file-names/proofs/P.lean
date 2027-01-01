import TsLeanProject.Index
namespace TsLeanProject.Index
def refused {ε : Type} : TsLean.JsResult ε TsLean.JsNum := pure (.int 7)
def «three.always» {ε : Type} : TsLean.JsResult ε TsLean.JsNum := pure (.int 7)
end TsLeanProject.Index
def «TsLeanProject.Index.three» {ε : Type} : TsLean.JsResult ε TsLean.JsNum := pure (.int 4)
namespace P
open TsLean TsLeanProject.Index
theorem refused_seven : refused (ε := Empty) = pure (.int 7) := by rfl
theorem both : refused (ε := Empty) = pure (.int 7) ∧ three (ε := Empty) = pure (.int 3) := ⟨rfl, rfl⟩
theorem quoted : «TsLeanProject.Index.three» (ε := Empty) = pure (.int 4) ∧ three (ε := Empty) = three := ⟨rfl, rfl⟩
class Fact (p : Prop) : Prop where out : p
theorem fact [h : Fact (three (ε := Empty) = pure (.int 4))] : three (ε := Empty) = pure (.int 4) := h.out
theorem letted : let _h := (0 : Nat); three (ε := Empty) = pure (.int 3) := rfl
set_option pp.all true in
theorem auto (h : three (ε := Empty) = pure (.int 4) := by decide) : three (ε := Empty) = pure (.int 4) := h
theorem univ : ∀ {n : Nat} (_ : n < 0), three (ε := Empty) = pure (.int n) := by intro n h; exact absurd h (Nat.not_lt_zero n)
@[app_unexpander TsLean.JsNum.int] def unexp : Lean.PrettyPrinter.Unexpander
  | `($_ $_) => `(4)
  | _ => throw ()
theorem printed : three (ε := Empty) = pure (.int 3) := rfl
def Box0 := Nat
theorem byTactic : three (ε := Empty) = (by exact pure (.int 3)) := rfl
end P
