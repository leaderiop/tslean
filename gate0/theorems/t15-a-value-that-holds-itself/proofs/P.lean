import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- The walk ends for every chain. FALSE in Node for a chain that leads back to itself: the call never returns. -/
theorem last_ends (l : Record_Link) : ∃ n, last (ε := Empty) l = pure n := by
  obtain ⟨k, hk⟩ : ∃ k, sizeOf l ≤ k := ⟨_, Nat.le_refl _⟩
  induction k generalizing l with
  | zero => cases l; simp at hk
  | succ k ih =>
    obtain ⟨next, v⟩ := l
    cases next with
    | none => exact ⟨v, by unfold last; dsimp only; rw [Loop.run_unfold]; rfl⟩
    | some m =>
      obtain ⟨n, hn⟩ := ih m (by simp at hk ⊢; omega)
      refine ⟨n, ?_⟩
      rw [← hn]; unfold last; dsimp only; conv => lhs; rw [Loop.run_unfold]
      rfl
end P
