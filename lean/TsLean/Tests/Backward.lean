import TsLean.Backward

namespace TsLean.Tests.Backward

open TsLean TsLean.Backward

/-! `settle` turns the callee's completion into a value carrying its post-state. -/

#guard run (settle (pure ("r", 7)) : JsResult String (Except (String × Nat) (String × Nat))) =
  some (.ok (.ok ("r", 7)))

#guard run (settle (throwJs ("x", 1) : JsResult (String × Nat) (String × Nat)) : JsResult Unit (Except (String × Nat) (String × Nat))) =
  some (.ok (.error ("x", 1)))

#guard run (settle (failModel .unsupported : JsResult (String × Nat) (String × Nat)) : JsResult Unit (Except (String × Nat) (String × Nat))) =
  some (.error (.model .unsupported))

#guard run (settle (ExceptT.mk none : JsResult (String × Nat) (String × Nat)) : JsResult Unit (Except (String × Nat) (String × Nat))) =
  none

/-! `lift` pairs a forward throw with the post-state at the call. -/

#guard run (lift (pure 3 : JsResult String Nat) (9 : Nat)) = some (.ok 3)

#guard run (lift (throwJs "x" : JsResult String Nat) (9 : Nat)) =
  some (.error (.thrown ("x", 9)))

#guard run (lift (failModel .unsafeNumber : JsResult String Nat) (9 : Nat)) =
  some (.error (.model .unsafeNumber))

#guard run (lift (ExceptT.mk none : JsResult String Nat) (9 : Nat)) = none

/-- A model fault inside a backward call is not caught by `settle` and so is not
rethrown with a post-state: it stays a model fault of the caller. -/
example : run (settle (failModel .nonIntegral : JsResult (String × Nat) (String × Nat)) : JsResult Unit (Except (String × Nat) (String × Nat))) =
    some (.error (.model .nonIntegral)) := by simp

/-- `lift` then `settle` is the identity on the throw channel: the thrown value
and the post-state come back out unchanged. -/
example (e : String) (p : Nat) :
    run (settle (lift (throwJs e : JsResult String (Nat × Nat)) p) : JsResult Unit (Except (String × Nat) (Nat × Nat))) =
      some (.ok (.error (e, p))) := by
  simp [settle, lift, settleStep, liftStep, run, throwJs]

/-! A backward function may recurse through `settle`, and call a throwing forward
function through `lift`, under `partial_fixpoint` (the monotonicity lemmas). -/

structure Counter where
  n : Nat

def countdown (c : Counter) : JsResult (String × Counter) (Unit × Counter) := do
  let mut c := c
  if c.n > 0 then
    c := { c with n := c.n - 1 }
    let out ← settle (countdown c)
    match out with
    | .ok (_, post) => c := post
    | .error (e, post) => c := post; throwJs (e, c)
  pure ((), c)
partial_fixpoint

#guard (match run (countdown { n := 3 }) with | some (.ok (_, p)) => p.n == 0 | _ => false)

def liftedLoop (c : Counter) : JsResult (String × Counter) (Unit × Counter) := do
  let mut c := c
  if c.n > 0 then
    c := { c with n := c.n - 1 }
    let out ← settle (liftedLoop c)
    match out with
    | .ok (_, post) => c := post
    | .error (e, post) => c := post; throwJs (e, c)
  else
    lift (throwJs "boom" : JsResult String Unit) c
  pure ((), c)
partial_fixpoint

#guard (match run (liftedLoop { n := 3 }) with | some (.error (.thrown (e, p))) => e == "boom" && p.n == 0 | _ => false)

end TsLean.Tests.Backward
