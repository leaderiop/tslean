import TsLean.Array

namespace TsLean.Tests.Array

open TsLean

/-! Smoke tests for the hand-written surface of `TsLean.Array`. The
Node-derived grid lives in `TsLean.Tests.GridArray` and is generated. -/

#guard TsLean.Array.length ([JsNum.int 10, JsNum.int 20] : List JsNum) = .int 2

#guard TsLean.Array.canonicalIndex? 2 (.int 1) = some 1
#guard TsLean.Array.canonicalIndex? 2 (.int (-1)) = none
#guard TsLean.Array.canonicalIndex? 2 .frac = none
#guard run (TsLean.Array.reduce1 (fun (a _ : JsNum) => a) []) =
  some (.error (.thrown .typeError))

#guard run (TsLean.Array.reduce1 (fun (a _ : JsNum) => a) [(.int 7)]) =
  some (.ok (.int 7))


#guard TsLean.Array.sameValueZeroNum .nan .nan
#guard !TsLean.Array.strictNum .nan .nan
#guard TsLean.Array.strictNum (.int 0) (.int 0)

#guard run (TsLean.Array.cmpSign .nan : JsResult Unit Int) = some (.ok 0)
#guard run (TsLean.Array.cmpSign .frac : JsResult Unit Int) =
  some (.error (.model .nonIntegral))

/-! The translator's acceptance shape: a `partial_fixpoint` definition whose
recursive call sits inside `TsLean.Array.mapM`'s callback. This compiles only
because `monotone_mapM` is registered `@[partial_fixpoint_monotone]`. -/

def sumBelow (n : Nat) : JsResult Unit Nat := do
  if n = 0 then
    return 0
  let sums ← TsLean.Array.mapM (fun _ => sumBelow (n - 1)) (List.range n)
  return sums.foldl (· + ·) 0
partial_fixpoint
/-! `sumBelow n` maps `n - 1`-shaped recursions over `range n`, so every
level contributes `sumBelow (n - 1) = 0` bottom-up. -/

#guard run (sumBelow 3) = some (.ok 0)

/-! The same shape through the two-sided combinators: recursion inside
`filterM` and `reduceM` callbacks. -/

def countKept (n : Nat) : JsResult Unit Nat := do
  if n = 0 then
    return 0
  let kept ← TsLean.Array.filterM
    (fun _ => countKept (n - 1) >>= fun _ => pure true) (List.range n)
  return kept.length
partial_fixpoint

#guard run (countKept 3) = some (.ok 3)

end TsLean.Tests.Array
