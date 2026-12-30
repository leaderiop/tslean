/-!
The functions that `verify` takes for ones that never look at a value they pass on (`carries` in `packages/cli/src/lean/zeros.ts`,
T-P6-680). For each: whatever `g` does to the values, before or after, the answer is the same. A `g` that makes one value of 0 and
-0 is one of them, so the function cannot tell the two apart.
-/

namespace TsLean.Tests.Carries

variable {α β γ δ : Type} (g : α → β)

theorem List.length (xs : List α) : (xs.map g).length = xs.length := by simp
theorem List.isEmpty (xs : List α) : (xs.map g).isEmpty = xs.isEmpty := by simp
theorem List.map (f : β → γ) (h : α → γ) (e : ∀ a, f (g a) = h a) (xs : List α) : (xs.map g).map f = xs.map h := by simp [Function.comp_def, e]
theorem List.filter (p : β → Bool) (xs : List α) : (xs.map g).filter p = (xs.filter fun a => p (g a)).map g := by simp [List.filter_map, Function.comp_def]
theorem List.all (p : β → Bool) (xs : List α) : (xs.map g).all p = xs.all fun a => p (g a) := by simp [Function.comp_def]
theorem List.any (p : β → Bool) (xs : List α) : (xs.map g).any p = xs.any fun a => p (g a) := by simp [Function.comp_def]
theorem List.foldl (f : γ → β → γ) (c : γ) (xs : List α) : (xs.map g).foldl f c = xs.foldl (fun c a => f c (g a)) c := by simp [List.foldl_map]
theorem List.foldr (f : β → γ → γ) (c : γ) (xs : List α) : (xs.map g).foldr f c = xs.foldr (fun a c => f (g a) c) c := by simp [List.foldr_map]
theorem List.reverse (xs : List α) : (xs.map g).reverse = xs.reverse.map g := by simp
theorem List.take (n : Nat) (xs : List α) : (xs.map g).take n = (xs.take n).map g := by simp
theorem List.drop (n : Nat) (xs : List α) : (xs.map g).drop n = (xs.drop n).map g := by simp
theorem List.head? (xs : List α) : (xs.map g).head? = xs.head?.map g := by simp
theorem List.getLast? (xs : List α) : (xs.map g).getLast? = xs.getLast?.map g := by simp
theorem Option.isSome (x : Option α) : (x.map g).isSome = x.isSome := by simp
theorem Option.isNone (x : Option α) : (x.map g).isNone = x.isNone := by simp
theorem Option.getD (x : Option α) (a : α) : (x.map g).getD (g a) = g (x.getD a) := by cases x <;> rfl
theorem Option.map (f : β → γ) (x : Option α) : (x.map g).map f = x.map fun a => f (g a) := by cases x <;> rfl
theorem Option.bind (f : β → Option γ) (x : Option α) : (x.map g).bind f = x.bind fun a => f (g a) := by cases x <;> rfl
theorem id (a : α) : _root_.id (g a) = g (_root_.id a) := rfl
theorem Function.comp (f : β → γ) (h : δ → α) (d : δ) : _root_.Function.comp f (_root_.Function.comp g h) d = f (g (h d)) := rfl
theorem ExceptT.mk (x : List (Except γ α)) : _root_.ExceptT.mk (x.map (Except.map g)) = (_root_.ExceptT.mk x : ExceptT γ List α).run.map (Except.map g) := rfl
theorem ExceptT.run (x : ExceptT γ List α) : _root_.ExceptT.run (_root_.ExceptT.mk (x.run.map (Except.map g))) = x.run.map (Except.map g) := rfl

end TsLean.Tests.Carries
