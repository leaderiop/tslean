import TsLean.Result

namespace TsLean.Tests.Result

open TsLean

#guard run (throwJs "boom" : JsResult String Nat) =
  some (.error (.thrown "boom"))

#guard run (failModel .unsupported : JsResult String Nat) =
  some (.error (.model .unsupported))

#guard run (throwJs "boom" : JsResult String Nat) ≠
  run (failModel .unsupported : JsResult String Nat)

#guard run (tryCatch (throwJs "boom") (fun _ => pure 8) : JsResult String Nat) =
  some (.ok 8)

#guard run (tryCatch (failModel .unsafeNumber) (fun _ => pure 8) : JsResult String Nat) =
  some (.error (.model .unsafeNumber))

def countDown (n : Nat) : JsResult String Nat := do
  if n = 0 then
    return 0
  let previous ← countDown (n - 1)
  return previous + 1
partial_fixpoint

#guard run (countDown 3) = some (.ok 3)

def divergent : JsResult String Nat := ExceptT.mk none

#guard run divergent = none

opaque externalResult : JsResult String Nat

example : isOk (pure 4 : JsResult String Nat) := by
  exact ⟨4, rfl⟩

example : neverFails (pure 4 : JsResult String Nat) := by
  intro fault
  simp

end TsLean.Tests.Result
