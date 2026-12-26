import Core
import Std.Data.ExtTreeMap
open TsLean
namespace HeapMemo.Run
/-! `for (a of objects) a.n += 1`, twice, in the carrier; then the sum. Run by the interpreter. -/
structure Obj where n : Nat
structure F where
  next : Nat
  m : Nat → Option Obj
structure T where
  next : Nat
  m : Store Obj
/-- The function store of the study's experiment. -/
def getF (r : Ref Obj) : St F String Obj := fun h =>
  match h.m r.addr with
  | some c => some (.ok c, h)
  | none => some (.error (.model .unsupported), h)
def setF (r : Ref Obj) (c : Obj) : St F String Unit := fun h =>
  some (.ok (), { h with m := fun b => if b = r.addr then some c else h.m b })
def newF (c : Obj) : St F String (Ref Obj) := fun h =>
  some (.ok ⟨h.next⟩, ⟨h.next + 1, fun b => if b = h.next then some c else h.m b⟩)
/-- The sealed store of `Core.lean`. -/
instance : Has T Obj := ⟨(·.m), fun h s => { h with m := s }, (·.next), fun h => { h with next := h.next + 1 }⟩
def progF (k : Nat) : St F String Nat := do
  let mut os := #[]
  for _ in [0:k] do os := os.push (← newF ⟨0⟩)
  for _ in [0:2] do for o in os do setF o ⟨(← getF o).n + 1⟩
  let mut t := 0
  for o in os do t := t + (← getF o).n
  return t
def progT (k : Nat) : St T String Nat := do
  let mut os := #[]
  for _ in [0:k] do os := os.push (← alloc (⟨0⟩ : Obj))
  for _ in [0:2] do for o in os do o.set ⟨(← o.get).n + 1⟩
  let mut t := 0
  for o in os do t := t + (← o.get).n
  return t
def ok (k : Nat) {σ} : Option (Except (JsFault String) Nat × σ) → Bool
  | some (.ok n, _) => n == 2 * k
  | _ => false
def main : IO Unit := do
  for k in [500, 1000, 2000, 4000] do
    let a ← IO.monoMsNow
    unless ok k (progF k ⟨0, fun _ => none⟩) do IO.println "wrong"
    let b ← IO.monoMsNow
    unless ok k (progT k ⟨0, Store.empty⟩) do IO.println "wrong"
    let c ← IO.monoMsNow
    IO.println s!"{k} objects: function {b - a} ms, sealed store {c - b} ms"
end HeapMemo.Run
def main := HeapMemo.Run.main
