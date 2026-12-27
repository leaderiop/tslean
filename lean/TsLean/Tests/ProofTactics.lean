import TsLean

/-!
# The tactics of a proof about generated code

A generated module imports `TsLean`, and a proof imports the generated module. The library does not import Lean's compiler
(T-P6-419), so this file, which imports the library alone, holds what `docs/getting-started.md` says: the tactics of Lean work
with that, `mvcgen` included, with the lemmas of `Std` and with macros of the proof's own. `bv_decide` is not here: its proofs
rest on an axiom of the compiled checker, which the audit refuses.
-/

namespace TsLean.Tests.ProofTactics

example (a b : Nat) (h : a < b) : a + 1 ≤ b := by omega
example (a b : Nat) (h : a = b) : b = a := by simp [h]
example (a b : Nat) (h : a = b) : b = a := by simp_all
example : 2 + 2 = 4 := by decide
example (a b c : Nat) (h : a = b) (g : b = c) : a = c := by grind
example (a b : Bool) (h : a = true) : (a || b) = true := by grind
example (x y : BitVec 32) : x + y = y + x := by bv_normalize
example (x y : BitVec 8) (h : x < y) : ¬ (y ≤ x) := by bv_omega
example (a b c : Nat) : a + b + c = c + b + a := by ac_rfl
example (a b c : Nat) : a + b + c = c + b + a := by grind
example (p q : Prop) (hp : p) (hq : q) : p ∧ q := by constructor <;> assumption
example (xs : List Nat) : xs ++ [] = xs := by induction xs with | nil => rfl | cons x xs ih => simp
example (p q : Prop) (h : p ∨ q) : q ∨ p := by rcases h with h | h; exact .inr h; exact .inl h
example (a b : Nat) : (if a = b then 1 else 2) ≤ 2 := by split <;> decide
example (f : Nat → Nat) (h : ∀ x, f x = x) : f = id := by funext x; exact h x
example : ∃ n : Nat, n > 3 := by exists 4
example (a : Int) (h : 0 ≤ a) : a.toNat = a := by omega
example (a b : Nat) (h : a ≤ b) : a ≤ b := by calc a ≤ b := h
example (a b : Nat) (h : a = b) : b = a := by first | (symm; assumption) | rfl
example (p q : Prop) (h : p → q) (hp : p) : q := by simpa using h hp
example (p q : Prop) (h : p → q) (hp : p) : q := by solve_by_elim
example (a b : Nat) (h : a = b) : b = a := by subst h; rfl
example (a b : Nat) (h : a = b) : b = a := by injections; exact h.symm
example (a b : Nat) (h : ¬ a = b) (g : a = b) : False := by contradiction
example (a b : Nat) : a = b ∨ a ≠ b := by by_cases h : a = b; exact .inl h; exact .inr h
example (x : Nat) : (fun y => y + x) 1 = 1 + x := by show 1 + x = 1 + x; rfl
example (m : Std.HashMap Nat Nat) : (m.insert 1 2)[1]? = some 2 := by simp
example (a b : Nat) (h : a = b) : a + 0 = b := by
  conv => lhs; rw [Nat.add_zero]
  exact h
example (n : Nat) (h : (n : Int) = 3) : n = 3 := by exact_mod_cast h

-- What `simp?` writes: names of simprocs that the compiler declares. They work without an import of it.
example : (if 1 < 2 then 3 else 4) = 3 := by simp only [Nat.reduceLT, ↓reduceIte]
example : (if _ : 1 < 2 then 3 else 4) = 3 := by simp only [Nat.reduceLT, ↓reduceDIte]
example (x : Nat) : x + (2 + 3) = x + 5 := by simp only [Nat.reduceAdd]
example (x : Nat) (h : x + 2 = 5) : x = 3 := by simp only [Nat.reduceEqDiff] at h; exact h
example : ¬ (none = some 1) := by simp only [reduceCtorEq, not_false_eq_true]
example : "a" ++ "b" = "ab" := by simp only [String.reduceAppend]
example : (3 : Int) + 4 = 7 := by simp only [Int.reduceAdd]

macro "close" : tactic => `(tactic| first | assumption | simp_all | omega)
example (a b : Nat) (h : a < b) : a ≤ b := by close
syntax "by_term " term : tactic
macro_rules | `(tactic| by_term $t) => `(tactic| exact $t)
example : 1 = 1 := by by_term rfl

open Std.Do in
#guard_msgs (drop warning) in
example : ⦃⌜True⌝⦄ (pure 1 : Id Nat) ⦃⇓ r => ⌜r = 1⌝⦄ := by mvcgen

end TsLean.Tests.ProofTactics
