import TsLean.Lib.Date

/-!
`TsLean.Lib.Clock` — clock reads as fresh, unconstrained inputs (T-P6-60,
H-18 option (a), D-17; ECMA-262 §21.4.2.1 step 3, §21.4.3.1).

`new Date()` and `Date.now()` read the host clock. A read is an INPUT of the
run, not an assumption about it: a translated function that reads the clock
(directly or through a callee) takes a `Clock`, and every theorem about it
quantifies over all of them.

**What a `Clock` is.** The values of the reads of a run, one per *position*. A
position is the list of sites that leads to the read: the number of a call
site for every call entered, then the number of the read's own site. The
translator numbers the sites of a function in evaluation order and never
reuses a number: the read at site `n` is `clock.now n`, and the callee at site
`n` gets `clock.sub n`, the reads below it. It refuses a read (or a call of a
function that reads) in a loop, in a callback and in a module constant, so a
site is evaluated at most once per activation and two reads of a run always
have two positions (`now_sub_ne`, `sub_ne`). The lexicographic order of the
positions is the order in which the run reads the clock.

**Nothing relates two reads.** A clock is any function of the position whose
values are time values. `Clock.realize`: whatever values a run read, in
whatever order (equal, increasing or, after the host clock was set back,
decreasing), some clock gives exactly them, so a theorem over all clocks covers
the run. There is no shared `now` (it would prove `sameDay(null, null)`, which
is false at midnight) and no monotonicity: `Tests/Clock.lean` proves that both
fail.

**The one constraint** is `valid`: a read is an integral time value, at most
`8.64e15` in magnitude (TimeClip, §21.4.1.31), never NaN. ECMA-262 gives it:
both members return the time value of the current time.
-/
namespace TsLean

namespace JsDate

/-- The clock reads of a run, by position (see the module header). -/
structure Clock where
  /-- The time value read at a position. -/
  read : List Nat → Int
  /-- Every read is a time value (§21.4.1.1, §21.4.1.31 TimeClip). -/
  valid : ∀ p, -maxTimeValue ≤ read p ∧ read p ≤ maxTimeValue

namespace Clock

/-- `Date.now()` (§21.4.3.1) at site `n`. -/
def now (c : Clock) (n : Nat) : JsNum := .int (c.read [n])

/-- `new Date()` (§21.4.2.1 step 3) at site `n`: a new cell holding the read. -/
def date (c : Clock) (n : Nat) : Cell :=
  ⟨c.now n, by simp only [now, validTime, decide_eq_true_eq]; exact c.valid [n]⟩

/-- The reads below the call at site `n`: the callee's clock. -/
def sub (c : Clock) (n : Nat) : Clock := ⟨fun p => c.read (n :: p), fun p => c.valid (n :: p)⟩

/-- A read is a time value. -/
theorem now_valid (c : Clock) (n : Nat) : validTime (c.now n) = true := (c.date n).valid

/-- The clock whose reads are `f`, where `f` gives a time value, and 0 elsewhere. -/
def ofFn (f : List Nat → Int) : Clock where
  read p := if -maxTimeValue ≤ f p ∧ f p ≤ maxTimeValue then f p else 0
  valid p := by
    split
    · assumption
    · unfold maxTimeValue; omega

/-- The clock the DRT oracle runs with. Its values are never compared: a case
whose run in Node reaches a clock read is excluded (EL-COMP-009 §8.1). -/
def epoch : Clock := ofFn fun _ => 0

/-- The clock that gives the listed reads (the first entry of a position), and 0 elsewhere. -/
def ofReads (reads : List (List Nat × Int)) : Clock := ofFn fun p => (reads.lookup p).getD 0

/-- Whatever a run read, a clock gives it: for any list of reads at pairwise
different positions, each a time value, there is a clock whose value at every
listed position is the listed one. No order of the values is required. -/
theorem realize (reads : List (List Nat × Int))
    (distinct : reads.Pairwise fun a b => a.1 ≠ b.1)
    (valid : ∀ r ∈ reads, -maxTimeValue ≤ r.2 ∧ r.2 ≤ maxTimeValue) :
    ∃ c : Clock, ∀ r ∈ reads, c.read r.1 = r.2 := by
  refine ⟨ofReads reads, fun r hr => ?_⟩
  have hl : reads.lookup r.1 = some r.2 := by
    clear valid
    induction reads with
    | nil => simp at hr
    | cons x xs ih =>
      obtain ⟨hx, hxs⟩ := List.pairwise_cons.mp distinct
      rcases List.mem_cons.mp hr with rfl | hr
      · simp [List.lookup]
      · have : (r.1 == x.1) = false := by simpa using fun h => hx r hr h.symm
        simp only [List.lookup, this]
        exact ih hxs hr
  simp only [ofReads, ofFn, hl, Option.getD_some, valid r hr, and_self, ite_true]

/-- A read and any read below a call are at different positions, whatever the sites. -/
theorem now_sub_ne (n m : Nat) {q : List Nat} (h : q ≠ []) : [n] ≠ m :: q := by
  cases q with
  | nil => exact absurd rfl h
  | cons => simp

/-- The reads below two call sites are at different positions. -/
theorem sub_ne {n m : Nat} (h : n ≠ m) (p q : List Nat) : n :: p ≠ m :: q := by simp [h]

end Clock

end JsDate

end TsLean
