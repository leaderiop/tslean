import TsLean.Array

namespace TsLean.Tests.Array

open TsLean

/-! Smoke tests for the hand-written surface of `TsLean.Array`. The
Node-derived grid lives in `TsLean.Tests.GridArray` and is generated. -/

#guard TsLean.Array.length ([JsNum.int 10, JsNum.int 20] : List JsNum) = .int 2

#guard TsLean.Array.canonicalIndex? 2 (.int 1) = some 1
#guard TsLean.Array.canonicalIndex? 2 (.int (-1)) = none
#guard TsLean.Array.canonicalIndex? 2 (.frac .oneHalf) = none
#guard run (TsLean.Array.reduce1 (fun (a _ : JsNum) => a) []) =
  some (.error (.thrown .typeError))

#guard run (TsLean.Array.reduce1 (fun (a _ : JsNum) => a) [(.int 7)]) =
  some (.ok (.int 7))


#guard run (TsLean.Array.sameValueZeroNumM .nan .nan : JsResult Unit Bool) = some (.ok true)
#guard run (TsLean.Array.strictNumM .nan .nan : JsResult Unit Bool) = some (.ok false)
#guard run (TsLean.Array.strictNumM (.int 0) (.int 0) : JsResult Unit Bool) = some (.ok true)

/-! T-P1-21: the model does not compare two `frac` operands, so the number element equalities and every search built on them
fail `nonIntegral` there instead of answering `true`. A `frac` against a
non-`frac` is decided. -/

#guard run (TsLean.Array.sameValueZeroNumM (.frac .oneHalf) (.frac .oneHalf) : JsResult Unit Bool) =
  some (.error (.model .nonIntegral))
#guard run (TsLean.Array.strictNumM (.frac .oneHalf) (.frac .oneHalf) : JsResult Unit Bool) =
  some (.error (.model .nonIntegral))
#guard run (TsLean.Array.strictNumM (.frac .oneHalf) (.int 1) : JsResult Unit Bool) = some (.ok false)
#guard run (TsLean.Array.sameValueZeroNumM .nan (.frac .oneHalf) : JsResult Unit Bool) = some (.ok false)
-- JS: [0.5].includes(0.7) = false, [0.5].indexOf(0.7) = -1, [0.5].lastIndexOf(0.7) = -1.
#guard run (TsLean.Array.includesM TsLean.Array.sameValueZeroNumM [(.frac .oneHalf)] (.frac .oneHalf) : JsResult Unit Bool) =
  some (.error (.model .nonIntegral))
#guard run (TsLean.Array.indexOfM TsLean.Array.strictNumM [(.frac .oneHalf)] (.frac .oneHalf) : JsResult Unit JsNum) =
  some (.error (.model .nonIntegral))
#guard run (TsLean.Array.lastIndexOfM TsLean.Array.strictNumM [(.frac .oneHalf)] (.frac .oneHalf) : JsResult Unit JsNum) =
  some (.error (.model .nonIntegral))
-- A hit before the first frac-vs-frac comparison answers; the walk stops there.
#guard run (TsLean.Array.includesM TsLean.Array.sameValueZeroNumM [.int 1, (.frac .oneHalf)] (.int 1) : JsResult Unit Bool) =
  some (.ok true)
#guard run (TsLean.Array.lastIndexOfM TsLean.Array.strictNumM [(.frac .oneHalf), .int 1] (.int 1) : JsResult Unit JsNum) =
  some (.ok (.int 1))
-- lastIndexOf walks right to left: the frac at the end is compared first.
#guard run (TsLean.Array.lastIndexOfM TsLean.Array.strictNumM [.int 1, (.frac .oneHalf)] (.frac .oneHalf) : JsResult Unit JsNum) =
  some (.error (.model .nonIntegral))

#guard run (TsLean.Array.cmpSign .nan : JsResult Unit Int) = some (.ok 0)
#guard run (TsLean.Array.cmpSign (.frac .oneHalf) : JsResult Unit Int) =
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

/-! The index-passing combinators (T-P2-30): a recursive call inside each
`…IdxM` callback, which also reads the index. Each definition compiles only
because the combinator's monotonicity lemma is registered. -/

def depthMap (n : Nat) : JsResult Unit (List JsNum) := do
  if n = 0 then
    return []
  TsLean.Array.mapIdxM (fun _ i => depthMap (n - 1) >>= fun _ => pure i) (List.range n)
partial_fixpoint

#guard run (depthMap 3) = some (.ok [.int 0, .int 1, .int 2])

def keptAtEven (n : Nat) : JsResult Unit Nat := do
  if n = 0 then
    return 0
  let kept ← TsLean.Array.filterIdxM
    (fun _ i => keptAtEven (n - 1) >>= fun _ => pure (decide (i = .int 0) || decide (i = .int 2)))
    (List.range n)
  return kept.length
partial_fixpoint

#guard run (keptAtEven 3) = some (.ok 2)

def findAt (n : Nat) : JsResult Unit (Option Nat) := do
  if n = 0 then
    return none
  TsLean.Array.findIdxM (fun _ i => findAt (n - 1) >>= fun _ => pure (decide (i = .int 1)))
    (List.range n)
partial_fixpoint

#guard run (findAt 3) = some (.ok (some 1))

def someAt (n : Nat) : JsResult Unit Bool := do
  if n = 0 then
    return false
  TsLean.Array.someIdxM (fun _ i => someAt (n - 1) >>= fun _ => pure (decide (i = .int 2)))
    (List.range n)
partial_fixpoint

#guard run (someAt 3) = some (.ok true)
#guard run (someAt 2) = some (.ok false)

def everyAt (n : Nat) : JsResult Unit Bool := do
  if n = 0 then
    return true
  TsLean.Array.everyIdxM (fun (x : Nat) i => everyAt (n - 1) >>= fun _ => pure (decide (i = .int (x : Int))))
    (List.range n)
partial_fixpoint

#guard run (everyAt 3) = some (.ok true)

def indexSum (n : Nat) : JsResult Unit JsNum := do
  if n = 0 then
    return .int 0
  TsLean.Array.reduceIdxM (fun acc _ i => indexSum (n - 1) >>= fun _ => JsNum.add acc i)
    (.int 0) (List.range n)
partial_fixpoint

#guard run (indexSum 4) = some (.ok (.int 6))

end TsLean.Tests.Array
