import TsLean.Loop

namespace TsLean.Tests.Loop

open TsLean
open TsLean.Loop (Step Ctl)

/-- `while (i < n) { s = s + i; i = i + 1 }` over `(s, i)`, as the translator
emits it (Nat state for the test). -/
def sumBelowBody (n : Nat) (st : Nat × Nat) : JsResult String (Step (Nat × Nat) Nat) := do
  let mut s := st.1
  let mut i := st.2
  if !(i < n) then
    return (Step.done .normal (s, i))
  s := s + i
  i := i + 1
  pure (Step.next (s, i))

#guard match TsLean.run (Loop.run (sumBelowBody 4) (0, 0)) with
  | some (.ok (.normal, (6, 4))) => true
  | _ => false

-- A `return` from inside the loop leaves with its value and the state.
def findFirst (st : List Nat) : JsResult String (Step (List Nat) Nat) := do
  let x :: rest := st | return (Step.done .normal st)
  if x > 2 then
    return (Step.done (.ret x) rest)
  pure (Step.next rest)

#guard match TsLean.run (Loop.run findFirst [1, 5, 7]) with
  | some (.ok (.ret 5, [7])) => true
  | _ => false

-- A throw inside the loop propagates; the state is dropped.
#guard TsLean.run (Loop.run (fun (_ : Nat) => (throwJs "boom" : JsResult String (Step Nat Unit))) 0) =
  some (.error (.thrown "boom"))

-- A body that always continues diverges: `none`, never a value.
theorem run_forever : TsLean.run (Loop.run (fun (s : Nat) => (pure (.next s) : JsResult String (Step Nat Unit))) 0) = none := by
  unfold TsLean.run
  rw [Loop.run_eq_none_of_invariant _ (fun _ => True) (fun s _ => ⟨s, trivial, rfl⟩) 0 trivial]
  rfl

-- `try { … } finally { … }`: the finalizer runs after normal completion and
-- after a throw; its own throw replaces the outcome; a model failure skips it.
#guard TsLean.run (tryFinally (pure 1 : JsResult String Nat) (pure ())) = some (.ok 1)
#guard TsLean.run (tryFinally (throwJs "body" : JsResult String Nat) (pure ())) = some (.error (.thrown "body"))
#guard TsLean.run (tryFinally (pure 1 : JsResult String Nat) (throwJs "fin")) = some (.error (.thrown "fin"))
#guard TsLean.run (tryFinally (throwJs "body" : JsResult String Nat) (throwJs "fin")) = some (.error (.thrown "fin"))
#guard TsLean.run (tryFinally (failModel .nonIntegral : JsResult String Nat) (throwJs "fin")) =
  some (.error (.model .nonIntegral))
#guard TsLean.run (tryFinally (pure 1 : JsResult String Nat) (failModel .unsafeNumber)) =
  some (.error (.model .unsafeNumber))

-- A `partial_fixpoint` function may recurse from a loop body and from a
-- `try` block (the monotonicity lemmas).
def countViaLoop (n : Nat) : JsResult String Nat := do
  let (c, st) ← Loop.run (ρ := Nat) (fun (k : Nat) => do
    if k = 0 then
      return (Step.done (.ret 0) k)
    let r ← countViaLoop (k - 1)
    return (Step.done (.ret (r + 1)) k)) n
  match c with
  | .ret r => return r
  | _ => pure st
partial_fixpoint

#guard TsLean.run (countViaLoop 5) = some (.ok 5)

def countViaTry (n : Nat) : JsResult String Nat :=
  tryFinally (tryCatch (if n = 0 then pure 0 else do let r ← countViaTry (n - 1); pure (r + 1)) (fun _ => pure 0)) (pure ())
partial_fixpoint

#guard TsLean.run (countViaTry 4) = some (.ok 4)

end TsLean.Tests.Loop
