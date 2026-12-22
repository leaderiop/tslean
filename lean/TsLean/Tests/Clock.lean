import TsLean.Lib.Clock

/-! Tests of `TsLean.Lib.Clock` (T-P6-60, H-18): the reads of a run are
independent, unordered time values. Every statement below is about the
NEGATION of a relation between reads, so a model with one shared `now`, or
with ordered reads, does not compile here. -/
namespace TsLean.Tests.Clock

open TsLean TsLean.JsDate

-- two reads of one activation are not equal in every clock (no shared `now`)
theorem reads_independent : ¬ ∀ c : Clock, c.now 0 = c.now 1 := by
  intro h
  have := h (Clock.ofReads [([0], 0), ([1], 1)])
  revert this; decide

-- nor are the reads of two calls of one function, at the same site of the callee
theorem calls_independent : ¬ ∀ c : Clock, (c.sub 0).now 0 = (c.sub 1).now 0 := by
  intro h
  have := h (Clock.ofReads [([0, 0], 0), ([1, 0], 1)])
  revert this; decide

-- a later read may be smaller: no monotonicity
theorem not_monotone : ¬ ∀ c : Clock, c.read [0] ≤ c.read [1] := by
  intro h
  have := h (Clock.ofReads [([0], 1), ([1], 0)])
  revert this; decide

-- and a read below a call is not ordered with, or equal to, one of the caller
theorem callee_independent : ¬ ∀ c : Clock, (c.sub 0).now 0 = c.now 0 := by
  intro h
  have := h (Clock.ofReads [([0], 0), ([0, 0], 1)])
  revert this; decide

-- both ends of the TimeClip range are reads
example : ∃ c : Clock, c.read [0] = maxTimeValue ∧ c.read [1] = -maxTimeValue := by
  obtain ⟨c, h⟩ := Clock.realize [([0], maxTimeValue), ([1], -maxTimeValue)] (by decide) (by decide)
  exact ⟨c, h ([0], maxTimeValue) (by simp), h ([1], -maxTimeValue) (by simp)⟩

-- a read is never NaN, infinite or past the range
example (c : Clock) (n : Nat) : c.now n ≠ .nan := by simp [Clock.now]
example (c : Clock) (n : Nat) : validTime (c.now n) = true := c.now_valid n
example (c : Clock) (n : Nat) : timeValue (c.date n) = c.now n := rfl
#guard (Clock.ofFn fun _ => maxTimeValue + 1).now 0 == .int 0
#guard Clock.epoch.now 3 == .int 0

end TsLean.Tests.Clock
