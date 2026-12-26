import Core
import TsLean.Spec
open TsLean Std.Do
namespace HeapMemo.Vc
structure Cell where n : Int
structure Heap where
  next : Nat
  cells : Store Cell
instance : Has Heap Cell := ⟨(·.cells), fun h s => { h with cells := s }, (·.next), fun h => { h with next := h.next + 1 }⟩
abbrev M := St Heap String
/-- One rule turns an execution equation into a verification rule for the carrier. -/
theorem spec_of_exec {α} (m : M α) (Q : PostCond α (.except (JsFault String) (.arg Heap (.except PUnit .pure))))
    (P : Assertion (.arg Heap (.except PUnit .pure)))
    (h : ∀ s, (P s).down → match m.exec s with
      | none => (Q.2.2.1 ⟨⟩).down
      | some (.ok a, s') => (Q.1 a s').down
      | some (.error e, s') => (Q.2.1 e s').down) : ⦃P⦄ m ⦃Q⦄ := by
  intro s pre
  have post := h s pre
  simp only [wp, PredTrans.pushExcept, PredTrans.pushArg]
  generalize e : m.exec s = r at post
  change m s = r at e
  change (PredTrans.apply (Option.instWP._aux_1 (m s)) _).down
  rw [e]
  cases r with
  | none => exact post
  | some r => obtain ⟨r, s'⟩ := r; cases r <;> exact post
@[spec] theorem get_spec (r : Ref Cell) {Q : PostCond Cell (.except (JsFault String) (.arg Heap (.except PUnit .pure)))} :
    ⦃fun h => match h.cells r.addr with | some c => Q.1 c h | none => Q.2.1 (.model .unsupported) h⦄ (r.get : M Cell) ⦃Q⦄ :=
  spec_of_exec _ _ _ fun s pre => by cases e : s.cells r.addr <;> simpa [Has.look, e] using pre
@[spec] theorem set_spec (r : Ref Cell) (c : Cell) {Q : PostCond Unit (.except (JsFault String) (.arg Heap (.except PUnit .pure)))} :
    ⦃fun h => Q.1 () (Has.put h r.addr c)⦄ (r.set c : M Unit) ⦃Q⦄ :=
  spec_of_exec _ _ _ fun _ pre => pre
/-! `a.n -= k; b.n += k`, with the rules above and Lean's `mvcgen`. -/
def move (a b : Ref Cell) (k : Int) : M Unit := do
  let x ← a.get
  a.set { x with n := x.n - k }
  let y ← b.get
  b.set { y with n := y.n + k }
theorem move_spec (a b : Ref Cell) (k x y : Int) (ne : a.addr ≠ b.addr) :
    ⦃fun h => ⌜h.cells a.addr = some ⟨x⟩ ∧ h.cells b.addr = some ⟨y⟩⌝⦄ move a b k
    ⦃⇓ _ h => ⌜h.cells a.addr = some ⟨x - k⟩ ∧ h.cells b.addr = some ⟨y + k⟩⌝⦄ := by
  mvcgen [move]
  rename_i h pre
  simp only [pre.1]
  mvcgen
  simp [Has.put, Has.store, Has.look, ne.symm, pre.2]
  mvcgen
  simp [Has.put, Has.store, Has.look, ne]
#print axioms move_spec
end HeapMemo.Vc
