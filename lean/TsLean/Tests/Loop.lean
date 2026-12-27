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

attribute [local simp] TsLean.Spec.pure_inj

-- T-P2-35: the step-indexed unfolding evaluates (the fixpoint does not);
-- fuel 5 suffices for `sumBelowBody 4`, fuel 4 is exhausted (`none`).
#guard TsLean.run (Loop.runSpec (sumBelowBody 4) 5 (0, 0)) = some (.ok (.normal, (6, 4)))
#guard TsLean.run (Loop.runSpec (sumBelowBody 4) 4 (0, 0)) = none

-- The measure rule: the loop equals its unfolding, hence the value.
theorem sumBelowBody_four : Loop.run (sumBelowBody 4) (0, 0) = pure (.normal, (6, 4)) := by
  rw [Loop.run_eq_runSpec (sumBelowBody 4) (fun st => 4 - st.2) (fun st => st.2 ≤ 4) ?_ 5 _
    (by decide) (by decide)]
  · rfl
  · intro s s' hs h
    simp only [sumBelowBody] at h
    by_cases hi : s.2 < 4
    · simp [hi] at h
      subst h
      exact ⟨by simp; omega, by simp; omega⟩
    · simp [hi] at h

-- Termination and a value for every bound (no evaluation): `run_eq_pure`.
theorem sumBelowBody_terminates (n : Nat) : ∃ v, Loop.run (sumBelowBody n) (0, 0) = pure v := by
  apply Loop.run_eq_pure (sumBelowBody n) (fun st => n - st.2) (fun _ => True)
  · intro s s' _ h
    simp only [sumBelowBody] at h
    by_cases hi : s.2 < n
    · simp [hi] at h
      subst h
      exact ⟨trivial, by simp; omega⟩
    · simp [hi] at h
  · intro s _
    simp only [sumBelowBody]
    by_cases hi : s.2 < n <;> simp [hi]
  · trivial

-- Partial correctness: whatever `findFirst` returns with `ret x` has `x > 2`.
theorem findFirst_ret (xs : List Nat) (x : Nat) (rest : List Nat)
    (h : Loop.run findFirst xs = pure (.ret x, rest)) : x > 2 := by
  have := Loop.ok_of_run_eq_pure findFirst (fun _ => True)
    (fun v => ∀ y, v.1 = .ret y → y > 2) (fun _ => True) (fun s _ => by
      unfold findFirst
      cases s with
      | nil => intro y hy; cases hy
      | cons y ys =>
        by_cases hy : y > 2
        · simp only [hy, ite_true]
          intro z hz
          cases hz
          exact hy
        · simp only [hy, ite_false]
          exact ⟨trivial, trivial⟩) xs trivial _ h
  exact this x rfl

-- A throw in an iteration is the loop's result (the fault rule).
example : Loop.run (fun (_ : Nat) => (throwJs "boom" : JsResult String (Step Nat Unit))) 0 = throwJs "boom" :=
  Loop.run_eq_throwJs_of_body _ 0 "boom" rfl

/-! ### `try` over carried locals (T-P2-33) -/

/-- A step that throws on 0, like the fixtures' `guard`. -/
def guardNat (n : Nat) : JsResult String Nat := if n = 0 then throwJs "Zero" else pure n

/-- `let r = 0; try { r = 1; r = guard(n) } catch { r = r + 100 }; return r`,
as the translator emits it. -/
def keepsBeforeThrow (n : Nat) : JsResult String Nat := do
  let mut r := 0
  let (_, try_st) ← Carry.run (ε := String) (tryCatch (ε := String × type_of% r) (α := Unit × type_of% r)
    (do
      let mut r := r
      let _try_lift : Carry.Lift String (type_of% r) := Carry.tag r
      r := 1
      let _try_lift : Carry.Lift String (type_of% r) := Carry.tag r
      r := (← guardNat n)
      let _try_lift : Carry.Lift String (type_of% r) := Carry.tag r
      pure ((), r))
    (fun (_, try_s) => do
      let mut r := try_s
      r := r + 100
      pure ((), r)))
  r := try_st
  return r

-- the assignment before the throw reaches the handler (101, not 100)
#guard TsLean.run (keepsBeforeThrow 0) = some (.ok 101)
#guard TsLean.run (keepsBeforeThrow 7) = some (.ok 7)

-- the lift tags a throw with the most recent instance's state, and leaves values and model failures alone
#guard TsLean.run (@liftM (JsResult String) (JsResult (String × Nat)) (Carry.tag 3).toMonadLiftT _ (guardNat 0)) =
  some (.error (.thrown ("Zero", 3)))
#guard TsLean.run (@liftM (JsResult String) (JsResult (String × Nat)) (Carry.tag 3).toMonadLiftT _ (guardNat 2)) = some (.ok 2)
#guard TsLean.run (@liftM (JsResult String) (JsResult (String × Nat)) (Carry.tag 3).toMonadLiftT _ (failModel .nonIntegral : JsResult String Nat)) =
  some (.error (.model .nonIntegral))
-- `Carry.run` drops the state of an escaping throw; `Carry.nest` re-tags it for the enclosing `try`
#guard TsLean.run (Carry.run (throwJs ("x", 4) : JsResult (String × Nat) Nat)) = some (.error (.thrown "x"))
#guard TsLean.run (Carry.nest (fun t => (t, 9)) (throwJs ("x", 4) : JsResult (String × Nat) Nat)) =
  some (.error (.thrown ("x", (4, 9))))

-- `tryFinallyState`: the finalizer starts from the body's state, after a value or a throw, and its state is kept
#guard TsLean.run (tryFinallyState (pure ((), 1) : JsResult (String × Nat) (Unit × Nat)) (fun s => pure (s * 10))) =
  some (.ok ((), 10))
#guard TsLean.run (tryFinallyState (throwJs ("x", 2) : JsResult (String × Nat) (Unit × Nat)) (fun s => pure (s * 10))) =
  some (.error (.thrown ("x", 20)))
-- its own throw replaces the outcome; a model failure skips it
#guard TsLean.run (tryFinallyState (pure ((), 1) : JsResult (String × Nat) (Unit × Nat)) (fun s => throwJs ("fin", s))) =
  some (.error (.thrown ("fin", 1)))
#guard TsLean.run (tryFinallyState (failModel .nonIntegral : JsResult (String × Nat) (Unit × Nat)) (fun s => throwJs ("fin", s))) =
  some (.error (.model .nonIntegral))

-- A `partial_fixpoint` function may recurse from a carrying block (the monotonicity lemmas).
def countViaCarry (n : Nat) : JsResult String Nat := do
  let mut r := 0
  let (_, st) ← Carry.run (ε := String) (tryFinallyState (tryCatch (ε := String × type_of% r) (α := Unit × type_of% r)
      (do
        let mut r := r
        let _try_lift : Carry.Lift String (type_of% r) := Carry.tag r
        if n = 0 then throwJs ("zero", r)
        let t ← countViaCarry (n - 1)
        r := t + 1
        pure ((), r))
      (fun (_, s) => pure ((), s)))
    (fun s => pure s))
  r := st
  return r
  partial_fixpoint

#guard TsLean.run (countViaCarry 3) = some (.ok 3)

/-! ### A `Loop.run` loop inside a carrying `try` (T-P2-61) -/

/-- `let r = 0; try { let i = n; while (i >= 0) { r = r + guard(i); i = i - 1 } } catch { return r + 100 }; return r`,
as the translator emits it: the loop runs at the block's error type, its iteration re-declares the lift. -/
def whileInTry (n : Nat) : JsResult String Nat := do
  let mut r := 0
  let (try_ctl, try_st) ← Carry.run (ε := String) (tryCatch (ε := String × type_of% r) (α := Loop.Ctl Nat × type_of% r)
    (do
      let mut r := r
      let _try_lift : Carry.Lift String (type_of% r) := Carry.tag r
      let i : Int := n
      let (_, loop_st) ← Loop.run (ε := String × type_of% r) (ρ := Nat) (fun (loop : type_of% (r, i)) => do
          let mut r := loop.1
          let mut i := loop.2
          let _try_lift : Carry.Lift String (type_of% r) := Carry.tag r
          if !(i ≥ 0) then
            return (Loop.Step.done .normal (r, i))
          r := r + (← guardNat i.toNat)
          let _try_lift : Carry.Lift String (type_of% r) := Carry.tag r
          i := i - 1
          pure (Loop.Step.next (r, i))
        ) (r, i)
      r := loop_st.1
      pure (Loop.Ctl.normal, r))
    (fun (_, try_s) => do
      let r := try_s
      pure (Loop.Ctl.ret (r + 100), r)))
  r := try_st
  match try_ctl with
  | .ret v => return v
  | _ => return r

-- the throw in the fourth iteration carries `r` = 3 + 2 + 1 (106, not the 100 of the value at the loop's start)
#guard TsLean.run (whileInTry 3) = some (.ok 106)
#guard TsLean.run (whileInTry 0) = some (.ok 100)

-- A `partial_fixpoint` function may recurse from a loop at the pair error type inside a carrying block.
def sumViaCarriedLoop (n : Nat) : JsResult String Nat := do
  let mut r := 0
  let (_, st) ← Carry.run (ε := String) (tryCatch (ε := String × type_of% r) (α := Unit × type_of% r)
      (do
        let mut r := r
        let _try_lift : Carry.Lift String (type_of% r) := Carry.tag r
        let (_, loop_st) ← Loop.run (ε := String × type_of% r) (ρ := Unit) (fun (loop : type_of% (r, n)) => do
            let mut r := loop.1
            let i := loop.2
            if i = 0 then return (Loop.Step.done .normal (r, i))
            let t ← sumViaCarriedLoop (i - 1)
            r := r + t + 1
            pure (Loop.Step.next (r, i - 1))
          ) (r, n)
        r := loop_st.1
        pure ((), r))
      (fun (_, s) => pure ((), s)))
  r := st
  return r
  partial_fixpoint

#guard TsLean.run (sumViaCarriedLoop 0) = some (.ok 0)
#guard TsLean.run (sumViaCarriedLoop 2) = some (.ok 3)

end TsLean.Tests.Loop
