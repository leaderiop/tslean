import TsLean
import TsLeanCorpus.Apps.IterativeJsonDepthGuard

/-!
# IterativeJsonDepthGuard — proofs over the GENERATED corpus (T-P2-23, T-P2-119)

`fixtures/apps/iterative-json-depth-guard.ts` has two declarations, both emitted since T-P0-79:

| Declaration | Legacy theorems | Here |
| --- | --- | --- |
| `isPlainObject` | 2: `isPlainObject_arr`, `isPlainObject_obj` | proved (T-P2-23) |
| `exceedsJsonDepth` (the `while` loop over an explicit stack) | 5: `exceedsJsonDepthRec_leaf_null`, `exceedsJsonDepth_arr_empty`, `exceedsJsonDepth_obj_empty`, `exceedsJsonDepthRec_mono`, `exceedsJsonDepth_mono` | proved over THE LOOP (T-P2-119) |

## How the loop is read (no recursive resynthesis, J5)

* `exceedsJsonDepth root m` is `TsLean.Loop.run (body m) [⟨root, 0⟩] >>= after` (`unfold_eq`, by `rfl`): `body` below
  is the emitted iteration, copied verbatim from `lean/TsLeanCorpus/Apps/IterativeJsonDepthGuard.lean`, and the `rfl`
  fails to build if the emission changes. `Loop.run` is a `partial_fixpoint`; everything is derived from its unfolding
  equation (`Loop.run_unfold`, `Loop.run_done`) and from `Loop.run_eq_runSpec` (the loop equals its step-indexed
  unfolding at any fuel above a decreasing measure).
* One iteration on a non-empty stack `st ++ [f]` (`body_snoc`): the JS test `f.depth > maxDepth`; if `true` the loop
  returns `true`, otherwise `push st f` (the children of `f.value` pushed at depth `f.depth + 1`, independent of the
  budget) and the next iteration. On the empty stack the loop leaves normally and the function returns `false`.
* **Termination measure**: the stacked values, weighted `mu s = Σ wt (sizeOf f.value)` with `wt n = (n + 1)!`
  (`body_decreases`). The plain total size does NOT decrease on every Lean value: `Unknown.obj` admits duplicate keys
  and `getProp` returns the first binding for each, so `{a: big, a: small}` pushes `big` twice. The weighted sum
  decreases because a value of size `n` has fewer than `n` children, each of size below `n`, and `n · n! < (n + 1)!`.
  `exceedsJsonDepth_terminates`: the loop never diverges.
* **Invariant** (legacy `exceedsJsonDepthRec_mono`, restated over the stack, `exceedsJsonDepth_stack_mono`): from the
  same stack, budget-`m2` `true` implies budget-`m1` `true` when `m1 <= m2`. Both runs pop the same frames and push the
  same children until the smaller budget stops early with `true`; by induction on the fuel of `runSpec`.

## Divergences from the legacy theorems (J1-J5, `.plan/reports/P2-proof-port/T-P2-11h.md`; as for `JsonDepthGuard`)

* J1: the budget is a JS number. `_arr_empty`/`_obj_empty` carry the premise `JsNum.gt (.int 0) m = pure false`; a
  negative budget exceeds at the root (`exceedsJsonDepth_arr_empty_neg`; Node: `exceedsJsonDepth([], -1)` is `true`).
* J2/J3: arrays are dense lists and values finite trees (the carrier's type), so no sparse or cyclic value exists here.
* J4 does not apply: the loop keeps its own stack, so the JS version has no `RangeError` on deep payloads either.
* J5: the legacy `exceedsJsonDepthRec` was the legacy extractor's recursive resynthesis; it is not in the program and
  is not re-introduced: `_leaf_null` and `_mono` are restated over the loop.
* J6: an `other` object (a `Date`) passes `isPlainObject`; its properties are not modelled, so the model FAILS
  (`exceedsJsonDepth_other_fails`): sound, not the JS answer (`false`).
* `exceedsJsonDepth_mono` holds for EVERY `JsNum` budget pair (NaN, infinities, `frac`), with no extra premise.
-/

namespace TsLeanProofs.IterativeJsonDepthGuard

open TsLean TsLean.Spec TsLeanCorpus.Apps.IterativeJsonDepthGuard

variable {ε : Type}

attribute [local simp] TsLean.Spec.pure_inj

/-! ## `isPlainObject` (T-P2-23) -/

/-- Legacy `isPlainObject_arr`: the predicate excludes arrays (the NS-01 fix the fixture's doc comment describes). -/
theorem isPlainObject_arr {ε : Type} (xs : List Unknown) :
    (isPlainObject (.arr xs) : JsResult ε Bool) = pure false := rfl

/-- Legacy `isPlainObject_obj`. -/
theorem isPlainObject_obj {ε : Type} (fs : List (JsString × Unknown)) :
    (isPlainObject (.obj fs) : JsResult ε Bool) = pure true := rfl

/-- The whole predicate (not in the legacy set): `true` exactly of an ordinary object or an `other` object (a `Date`, a
`Map`: Node `isPlainObject(new Date())` is `true`), as for `JsonPredicates.isPlainObject_iff` (D1). -/
theorem isPlainObject_iff {ε : Type} (v : Unknown) :
    (isPlainObject v : JsResult ε Bool) = pure true ↔ (∃ fs, v = .obj fs) ∨ v = .other .object := by
  have h : (isPlainObject v : JsResult ε Bool) =
      pure (decide (Unknown.typeTag v = .object) && !Unknown.isNull v && !Unknown.isArray v) := by
    cases v with
    | other t => cases t <;> rfl
    | _ => rfl
  rw [h]
  cases v with
  | other t => cases t <;> simp [Unknown.typeTag, Unknown.isNull, Unknown.isArray]
  | _ => simp [Unknown.typeTag, Unknown.isNull, Unknown.isArray]

/-! ## The emitted loop, read off the generated module -/

/-- A stack frame of the emitted loop (`{ value: unknown; depth: number }`). -/
abbrev Frame := Record_RecordDepthValueᵤ002D76a3302db291

/-- One iteration of the emitted `while` loop, verbatim from the generated module (`unfold_eq` checks it by `rfl`). -/
def body (maxDepth : JsNum) : List Frame → JsResult ε (Loop.Step (List Frame) Bool) :=
  fun (loop_1 : List Frame) => do
        let mut stack := loop_1
        let gt_2 ← TsLean.JsNum.gt (TsLean.Array.length stack) (TsLean.JsNum.int 0)
        if !gt_2 then
          return (TsLean.Loop.Step.done .normal stack)
        let frame := (_root_.List.getLast? stack)
        stack := (_root_.List.dropLast stack)
        if (frame).isNone then
          return (TsLean.Loop.Step.done .normal stack)
        let frame_some_3 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        let gt_4 ← TsLean.JsNum.gt frame_some_3.depth maxDepth
        if gt_4 then
          return (TsLean.Loop.Step.done (.ret true) stack)
        let frame_some_5 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
        if (TsLean.Unknown.isArray frame_some_5.value) then
          let frame_some_6 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let value_kind_7 ← (TsLean.Unknown.asArr frame_some_6.value).getDM (TsLean.failModel TsLean.ModelError.unsupported)
          for item in value_kind_7 do
            let frame_some_8 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
            let add_9 ← TsLean.JsNum.add frame_some_8.depth (TsLean.JsNum.int 1)
            stack := (TsLean.Array.concat stack (TsLean.List.ofArray [({ value := item, depth := add_9 } : Frame)]))
        else
          let frame_some_10 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
          let isPlainObject_11 ← TsLeanCorpus.Apps.IterativeJsonDepthGuard.isPlainObject frame_some_10.value
          if isPlainObject_11 then
            let frame_some_12 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
            let keys_13 ← TsLean.Unknown.keys frame_some_12.value
            for key in keys_13 do
              let frame_some_14 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
              let prop_15 ← TsLean.Unknown.getProp frame_some_14.value key
              let frame_some_16 ← frame.getDM (TsLean.failModel TsLean.ModelError.unsupported)
              let add_17 ← TsLean.JsNum.add frame_some_16.depth (TsLean.JsNum.int 1)
              stack := (TsLean.Array.concat stack (TsLean.List.ofArray [({ value := prop_15, depth := add_17 } : Frame)]))
        pure (TsLean.Loop.Step.next stack)

/-- The code after the loop: a `return` outcome returns its value, a normal exit falls through to `return false`. -/
def after (p : Loop.Ctl Bool × List Frame) : JsResult ε Bool :=
  match p.1 with
  | .ret r => pure r
  | _ => pure false

/-- The emitted function IS the emitted loop followed by `after` (definitional: a change of the emission breaks it). -/
theorem unfold_eq (root : Unknown) (m : JsNum) :
    exceedsJsonDepth (ε := ε) root m = (Loop.run (body (ε := ε) m) [{ value := root, depth := .int 0 }] >>= after) := by
  rfl

/-- What an iteration that does not stop pushes: the children of `f.value` at depth `f.depth + 1` (array elements, or the
values of a plain object's keys, in order). It does not read the budget. -/
def push (st : List Frame) (f : Frame) : JsResult ε (List Frame) := do
  let mut stack := st
  if (TsLean.Unknown.isArray f.value) then
    let value_kind_7 ← (TsLean.Unknown.asArr f.value).getDM (TsLean.failModel TsLean.ModelError.unsupported)
    for item in value_kind_7 do
      let add_9 ← TsLean.JsNum.add f.depth (TsLean.JsNum.int 1)
      stack := (TsLean.Array.concat stack (TsLean.List.ofArray [({ value := item, depth := add_9 } : Frame)]))
  else
    let isPlainObject_11 ← TsLeanCorpus.Apps.IterativeJsonDepthGuard.isPlainObject f.value
    if isPlainObject_11 then
      let keys_13 ← TsLean.Unknown.keys f.value
      for key in keys_13 do
        let prop_15 ← TsLean.Unknown.getProp f.value key
        let add_17 ← TsLean.JsNum.add f.depth (TsLean.JsNum.int 1)
        stack := (TsLean.Array.concat stack (TsLean.List.ofArray [({ value := prop_15, depth := add_17 } : Frame)]))
  pure stack

/-- The empty stack: the loop test `stack.length > 0` is `false`. -/
theorem body_nil (m : JsNum) : body (ε := ε) m [] = pure (.done .normal []) := rfl

/-- One iteration on a non-empty stack: pop `f`, test its depth, then stop with `true` or push its children. -/
theorem body_snoc (m : JsNum) (st : List Frame) (f : Frame) :
    body (ε := ε) m (st ++ [f]) = (JsNum.gt f.depth m >>= fun g =>
      if g then pure (.done (.ret true) st) else (push (ε := ε) st f >>= fun s' => pure (.next s'))) := by
  have hlen : (JsNum.gt (TsLean.Array.length (st ++ [f])) (JsNum.int 0) : JsResult ε Bool) = pure true := by
    simp [JsNum.gt, JsNum.lt, TsLean.Array.length]
  simp only [body, hlen, List.getLast?_concat, List.dropLast_concat, Option.isNone_some, Option.getDM, pure_bind, Bool.not_true]
  simp only [Bool.false_eq_true, ite_false]
  congr 1; funext g
  split
  · rfl
  · unfold push
    by_cases ha : f.value.isArray = true
    · simp only [ha, ite_true, bind_assoc]
      rfl
    · simp only [ha, Bool.false_eq_true, ite_false, bind_assoc]
      congr 1; funext b
      cases b
      · rfl
      · simp only [ite_true, bind_assoc]; rfl

theorem stack_cases (s : List Frame) : s = [] ∨ ∃ st f, s = st ++ [f] := by
  rcases List.eq_nil_or_concat s with h | ⟨st, f, h⟩
  · exact Or.inl h
  · exact Or.inr ⟨st, f, by rw [h, List.concat_eq_append]⟩

theorem run_nil (m : JsNum) : Loop.run (body (ε := ε) m) [] = pure (.normal, []) :=
  Loop.run_done _ _ _ _ (body_nil m)

/-- The first iteration, at the root frame (depth `0`). -/
theorem exceeds_root (root : Unknown) (m : JsNum) :
    exceedsJsonDepth (ε := ε) root m = (JsNum.gt (.int 0) m >>= fun g =>
      if g then pure true else (push (ε := ε) [] { value := root, depth := .int 0 } >>= fun s => Loop.run (body (ε := ε) m) s >>= after)) := by
  rw [unfold_eq, Loop.run_unfold, show [({ value := root, depth := .int 0 } : Frame)] = [] ++ [{ value := root, depth := .int 0 }] from rfl,
    body_snoc]
  simp only [bind_assoc]
  congr 1; funext g
  cases g with
  | true => rfl
  | false =>
    simp only [Bool.false_eq_true, ite_false, bind_assoc, pure_bind]

/-! ## JsNum facts (by cases on the five constructors) -/

theorem failModel_ne_pure {ε α : Type} (e : ModelError) (a : α) : (failModel e : JsResult ε α) ≠ pure a := by
  intro h; cases h

/-- `<` respects a `<=` on its left operand (as `JsonDepthGuard.lt_of_le_lt`). -/
theorem lt_of_le_lt (a b c : JsNum)
    (h1 : (JsNum.le a b : JsResult ε Bool) = pure true)
    (h2 : (JsNum.lt b c : JsResult ε Bool) = pure true) :
    (JsNum.lt a c : JsResult ε Bool) = pure true := by
  replace h1 := congrArg TsLean.run h1
  replace h2 := congrArg TsLean.run h2
  suffices h : TsLean.run (JsNum.lt a c : JsResult ε Bool) = TsLean.run (pure true : JsResult ε Bool) from
    congrArg ExceptT.mk h
  cases a <;> cases b <;> cases c <;>
    simp_all [TsLean.run, JsNum.le, JsNum.lt, failModel, pure, ExceptT.pure, ExceptT.mk, ExceptT.run] <;> omega

/-- If `d > m2` is a JS `false` and `m1 <= m2` (with `m2 ≠ +∞`), then `d > m1` is a boolean (no `frac` fault). -/
theorem lt_total_of_le (m1 m2 d : JsNum)
    (hle : (JsNum.le m1 m2 : JsResult ε Bool) = pure true) (hm2 : m2 ≠ .posInf)
    (h2 : (JsNum.lt m2 d : JsResult ε Bool) = pure false) :
    ∃ g, (JsNum.lt m1 d : JsResult ε Bool) = pure g := by
  cases m1 <;> cases m2 <;> cases d <;>
    first
    | exact absurd rfl hm2
    | exact ⟨_, rfl⟩
    | exact absurd hle (failModel_ne_pure _ _)
    | exact absurd h2 (failModel_ne_pure _ _)
    | (simp [JsNum.le] at hle; done)
    | (simp [JsNum.lt] at h2; done)

/-- Nothing exceeds `+∞`. -/
theorem gt_posInf (d : JsNum) : (JsNum.gt d .posInf : JsResult ε Bool) = pure false := by
  cases d <;> rfl

/-! ## Termination: the weighted-size measure -/

/-- `wt n = (n + 1)!`: the weight of a stacked value of size `n`. -/
def wt : Nat → Nat
  | 0 => 1
  | n + 1 => (n + 2) * wt n

theorem wt_pos : ∀ n, 0 < wt n
  | 0 => by decide
  | n + 1 => Nat.mul_pos (by omega) (wt_pos n)

theorem wt_mono : ∀ {a b : Nat}, a ≤ b → wt a ≤ wt b := by
  intro a b h
  induction h with
  | refl => exact Nat.le_refl _
  | step _ ih =>
    simp only [wt]
    have := wt_pos ‹Nat›
    exact Nat.le_trans ih (Nat.le_mul_of_pos_left _ (by omega))

/-- The termination measure: the weighted size of the stacked values. -/
noncomputable def mu (s : List Frame) : Nat := (s.map (fun f => wt (sizeOf f.value))).sum

theorem mu_append (a b : List Frame) : mu (a ++ b) = mu a + mu b := by
  simp [mu, List.sum_append]

theorem mu_snoc (st : List Frame) (f : Frame) : mu (st ++ [f]) = mu st + wt (sizeOf f.value) := by
  simp [mu]

/-- At most `n` children, each of size below `n`, weigh less than one value of size `n`. -/
theorem mu_lt_wt (ys : List Frame) (n : Nat) (hlen : ys.length ≤ n) (hsz : ∀ y ∈ ys, sizeOf y.value < n) :
    mu ys < wt n := by
  cases n with
  | zero =>
    cases ys with
    | nil => simp [mu, wt]
    | cons y _ => exact absurd (hsz y List.mem_cons_self) (by omega)
  | succ k =>
    have hle : mu ys ≤ ys.length * wt k := by
      induction ys with
      | nil => simp [mu]
      | cons y ys ih =>
        have h1 : wt (sizeOf y.value) ≤ wt k := wt_mono (by have := hsz y List.mem_cons_self; omega)
        have h2 := ih (by simp at hlen; omega) (fun z hz => hsz z (List.mem_cons_of_mem _ hz))
        simp only [mu, List.map_cons, List.sum_cons, List.length_cons] at h2 ⊢
        rw [Nat.succ_mul]; omega
    have := wt_pos k
    simp only [wt]
    have : ys.length * wt k < (k + 2) * wt k := Nat.mul_lt_mul_of_pos_right (by omega) this
    omega

theorem length_lt_sizeOf {α : Type} [SizeOf α] : ∀ (xs : List α), xs.length < sizeOf xs
  | [] => by simp
  | x :: xs => by have := length_lt_sizeOf xs; simp; omega

/-- A `for … of` loop that appends one element per item appends exactly one element per item. -/
theorem forIn_snoc {α : Type} (P : α → Frame → Prop)
    (F : α → List Frame → JsResult ε (ForInStep (List Frame)))
    (hF : ∀ x acc r, F x acc = pure r → ∃ y, r = .yield (acc ++ [y]) ∧ P x y) :
    ∀ (xs : List α) acc r, forIn xs acc F = pure r →
      ∃ ys, r = acc ++ ys ∧ ys.length = xs.length ∧ ∀ y ∈ ys, ∃ x ∈ xs, P x y
  | [], acc, r, h => by
    simp only [List.forIn_nil, pure_inj] at h
    exact ⟨[], by simp [h], rfl, by simp⟩
  | x :: xs, acc, r, h => by
    rw [List.forIn_cons] at h
    obtain ⟨st, hst, hk⟩ := (bind_eq_pure_iff _ _ _).mp h
    obtain ⟨y, rfl, hp⟩ := hF x acc st hst
    obtain ⟨ys, rfl, hl, hm⟩ := forIn_snoc P F hF xs _ r hk
    refine ⟨y :: ys, by simp, by simp [hl], ?_⟩
    intro z hz
    rcases List.mem_cons.mp hz with rfl | hz
    · exact ⟨x, List.mem_cons_self, hp⟩
    · obtain ⟨x', hx', hp'⟩ := hm z hz
      exact ⟨x', List.mem_cons_of_mem _ hx', hp'⟩

theorem sizeOf_arr_mem {c : Unknown} {xs : List Unknown} (h : c ∈ xs) : sizeOf c < sizeOf (Unknown.arr xs) := by
  have := List.sizeOf_lt_of_mem h
  simp only [Unknown.arr.sizeOf_spec]; omega

theorem sizeOf_obj_mem {p : JsString × Unknown} {fs : List (JsString × Unknown)} (hp : p ∈ fs) :
    sizeOf p.2 < sizeOf (Unknown.obj fs) := by
  have := List.sizeOf_lt_of_mem hp
  have hp2 : sizeOf p.2 < sizeOf p := by cases p; simp; omega
  simp only [Unknown.obj.sizeOf_spec]; omega

/-- Pushing the children of `f` in place of `f` decreases the measure (an `other` object faults, a leaf pushes nothing). -/
theorem push_decreases (st s' : List Frame) (f : Frame) (h : push (ε := ε) st f = pure s') :
    mu s' < mu (st ++ [f]) := by
  rw [mu_snoc]
  obtain ⟨d, v⟩ := f
  show mu s' < mu st + wt (sizeOf v)
  have leaf : push (ε := ε) st { depth := d, value := v } = pure st → mu s' < mu st + wt (sizeOf v) := by
    intro hp; rw [hp] at h; simp only [pure_inj] at h; subst h; have := wt_pos (sizeOf v); omega
  cases v with
  | arr xs =>
    simp only [push, Unknown.isArray, ite_true, Unknown.asArr, Option.getDM, pure_bind, bind_pure] at h
    obtain ⟨ys, rfl, hl, hm⟩ := forIn_snoc (fun x y => y.value = x) _ (by
      intro x acc r hr
      obtain ⟨a, _, hr⟩ := (bind_eq_pure_iff _ _ _).mp hr
      simp only [pure_inj] at hr
      exact ⟨_, hr.symm, rfl⟩) xs st s' h
    rw [mu_append]
    have := mu_lt_wt ys (sizeOf (Unknown.arr xs))
      (by have := length_lt_sizeOf xs; simp only [Unknown.arr.sizeOf_spec]; omega)
      (fun y hy => by obtain ⟨x, hx, rfl⟩ := hm y hy; exact sizeOf_arr_mem hx)
    omega
  | obj fs =>
    simp only [push, Unknown.isArray, Bool.false_eq_true, ite_false] at h
    rw [show (isPlainObject (.obj fs) : JsResult ε Bool) = pure true from rfl, pure_bind] at h
    simp only [↓reduceIte] at h
    rw [show (Unknown.keys (.obj fs) : JsResult ε (List JsString)) = pure (fs.map (·.1)) from rfl,
      pure_bind, bind_pure] at h
    obtain ⟨ys, rfl, hl, hm⟩ := forIn_snoc (fun _ y => ∃ p ∈ fs, y.value = p.2) _ (by
      intro k acc r hr
      obtain ⟨q, hq, hr⟩ := (bind_eq_pure_iff _ _ _).mp hr
      obtain ⟨a, _, hr⟩ := (bind_eq_pure_iff _ _ _).mp hr
      simp only [pure_inj] at hr
      refine ⟨_, hr.symm, ?_⟩
      simp only [Unknown.getProp, Unknown.ownFields, pure_bind] at hq
      split at hq
      · rename_i p hfind
        simp only [pure_inj] at hq
        exact ⟨p, List.mem_of_find?_eq_some hfind, hq.symm⟩
      · exact absurd hq (failModel_ne_pure _ _)) _ st s' h
    rw [mu_append]
    have := mu_lt_wt ys (sizeOf (Unknown.obj fs))
      (by have := length_lt_sizeOf fs; simp only [List.length_map] at hl; simp only [Unknown.obj.sizeOf_spec]; omega)
      (fun y hy => by obtain ⟨_, _, p, hp, hv⟩ := hm y hy; rw [hv]; exact sizeOf_obj_mem hp)
    omega
  | other t =>
    cases t with
    | object =>
      exfalso
      simp only [push, Unknown.isArray, Bool.false_eq_true, ite_false] at h
      rw [show (isPlainObject (.other .object) : JsResult ε Bool) = pure true from rfl, pure_bind] at h
      simp only [↓reduceIte] at h
      rw [show (Unknown.keys (.other .object) : JsResult ε (List JsString)) = failModel .unsupported from rfl] at h
      exact failModel_ne_pure _ _ h
    | _ => exact leaf rfl
  | _ => exact leaf rfl

/-- The measure decreases on every iteration that continues. -/
theorem body_decreases (m : JsNum) (s s' : List Frame) (h : body (ε := ε) m s = pure (.next s')) : mu s' < mu s := by
  rcases stack_cases s with rfl | ⟨st, f, rfl⟩
  · rw [body_nil] at h; simp at h
  · rw [body_snoc] at h
    obtain ⟨g, _, hk⟩ := (bind_eq_pure_iff _ _ _).mp h
    cases g with
    | true => simp at hk
    | false =>
      simp only [Bool.false_eq_true, ite_false] at hk
      obtain ⟨s'', hp, hs⟩ := (bind_eq_pure_iff _ _ _).mp hk
      simp only [pure_inj, Loop.Step.next.injEq] at hs
      subst hs
      exact push_decreases st s'' f hp

/-- The loop is its step-indexed unfolding at the fuel `mu s + 1`: it runs at most `mu s` iterations that continue. -/
theorem run_eq_fuel (m : JsNum) (s : List Frame) : Loop.run (body (ε := ε) m) s = Loop.runSpec (body (ε := ε) m) (mu s + 1) s :=
  Loop.run_eq_runSpec (body (ε := ε) m) mu (fun _ => True) (fun s s' _ h => ⟨trivial, body_decreases m s s' h⟩) _ s trivial
    (Nat.lt_succ_self _)

/-- A computation that does not diverge (it returns or faults). -/
def Total {α : Type} (m : JsResult ε α) : Prop := TsLean.run m ≠ none

theorem total_pure {α : Type} (a : α) : Total (pure a : JsResult ε α) := by simp [Total]

theorem total_failModel {α : Type} (e : ModelError) : Total (failModel e : JsResult ε α) := by simp [Total]

theorem total_bind {α β : Type} (m : JsResult ε α) (f : α → JsResult ε β)
    (hm : Total m) (hf : ∀ a, Total (f a)) : Total (m >>= f) := by
  unfold Total at *
  rw [TsLean.run_bind]
  cases h : TsLean.run m with
  | none => exact absurd h hm
  | some r =>
    cases r with
    | ok a => exact hf a
    | error e => simp

theorem total_forIn {α : Type} (F : α → List Frame → JsResult ε (ForInStep (List Frame)))
    (hF : ∀ x acc, Total (F x acc)) : ∀ (xs : List α) acc, Total (forIn xs acc F)
  | [], acc => by simp only [List.forIn_nil]; exact total_pure _
  | x :: xs, acc => by
    rw [List.forIn_cons]
    refine total_bind _ _ (hF x acc) ?_
    intro r
    cases r with
    | done b => exact total_pure _
    | yield b => exact total_forIn F hF xs b

theorem total_lt (a b : JsNum) : Total (JsNum.lt a b : JsResult ε Bool) := by
  cases a <;> cases b <;> first | exact total_pure _ | exact total_failModel _

theorem total_add (a b : JsNum) : Total (JsNum.add a b : JsResult ε JsNum) := by
  cases a <;> cases b <;> first | exact total_pure _ | exact total_failModel _ | (simp only [JsNum.add]; split <;> first | exact total_pure _ | exact total_failModel _)

theorem total_getProp (v : Unknown) (k : JsString) : Total (Unknown.getProp v k : JsResult ε Unknown) := by
  unfold Unknown.getProp
  refine total_bind _ _ ?_ ?_
  · cases v <;> first | exact total_pure _ | exact total_failModel _
  · intro fs; split <;> first | exact total_pure _ | exact total_failModel _

theorem total_push (st : List Frame) (f : Frame) : Total (push (ε := ε) st f) := by
  obtain ⟨d, v⟩ := f
  have hstep : ∀ (G : JsString → JsResult ε Unknown), (∀ k, Total (G k)) → ∀ (ks : List JsString),
      Total (forIn ks st fun key (acc : List Frame) => do
        let prop_15 ← G key
        let add_17 ← d.add (JsNum.int 1)
        pure (ForInStep.yield (Array.concat acc (List.ofArray [({ depth := add_17, value := prop_15 } : Frame)])))) := by
    intro G hG ks
    exact total_forIn _ (fun k acc => total_bind _ _ (hG k) (fun p => total_bind _ _ (total_add _ _) (fun _ => total_pure _))) ks st
  cases v with
  | arr xs =>
    simp only [push, Unknown.isArray, ite_true, Unknown.asArr, Option.getDM, pure_bind]
    exact total_bind _ _ (total_forIn _ (fun x acc => total_bind _ _ (total_add _ _) (fun _ => total_pure _)) xs st)
      (fun _ => total_pure _)
  | obj fs =>
    simp only [push, Unknown.isArray, Bool.false_eq_true, ite_false]
    rw [show (isPlainObject (.obj fs) : JsResult ε Bool) = pure true from rfl, pure_bind]
    simp only [↓reduceIte]
    rw [show (Unknown.keys (.obj fs) : JsResult ε (List JsString)) = pure (fs.map (·.1)) from rfl, pure_bind]
    exact total_bind _ _ (hstep _ (total_getProp _) _) (fun _ => total_pure _)
  | other t =>
    cases t with
    | object =>
      simp only [push, Unknown.isArray, Bool.false_eq_true, ite_false]
      rw [show (isPlainObject (.other .object) : JsResult ε Bool) = pure true from rfl, pure_bind]
      simp only [↓reduceIte]
      rw [show (Unknown.keys (.other .object) : JsResult ε (List JsString)) = failModel .unsupported from rfl]
      exact total_bind _ _ (total_failModel _) (fun _ => total_bind _ _ (total_forIn _ (fun _ _ => total_bind _ _ (total_getProp _ _) (fun _ => total_bind _ _ (total_add _ _) (fun _ => total_pure _))) _ _) (fun _ => total_pure _))
    | _ => exact total_pure _
  | _ => exact total_pure _

theorem total_body (m : JsNum) (s : List Frame) : Total (body (ε := ε) m s) := by
  rcases stack_cases s with rfl | ⟨st, f, rfl⟩
  · rw [body_nil]; exact total_pure _
  · rw [body_snoc]
    refine total_bind _ _ (total_lt _ _) ?_
    intro g; cases g
    · exact total_bind _ _ (total_push st f) (fun _ => total_pure _)
    · exact total_pure _

/-- **Termination**: `exceedsJsonDepth` returns or faults on every input; the loop never diverges. -/
theorem exceedsJsonDepth_terminates (root : Unknown) (m : JsNum) : TsLean.run (exceedsJsonDepth (ε := ε) root m) ≠ none := by
  rw [unfold_eq]
  exact Loop.run_bind_run_ne_none (body (ε := ε) m) mu (fun _ => True)
    (fun s s' _ h => ⟨trivial, body_decreases m s s' h⟩) (fun s _ => total_body m s) _ after
    (fun p => by unfold after; split <;> simp) trivial

/-! ## Legacy theorems: the leaf and the empty containers (J1, J5) -/

/-- Legacy `exceedsJsonDepthRec_leaf_null`, restated over the loop (J5): on `null` the result is exactly the JS comparison
`0 > maxDepth`, for every `JsNum` budget (one iteration that pushes nothing, then the empty stack). -/
theorem exceedsJsonDepth_null (m : JsNum) : exceedsJsonDepth (ε := ε) .null m = JsNum.gt (.int 0) m := by
  rw [exceeds_root]
  conv => rhs; rw [← bind_pure (JsNum.gt (.int 0) m)]
  congr 1; funext g
  cases g with
  | true => rfl
  | false => rw [show push (ε := ε) [] { value := .null, depth := .int 0 } = pure [] from rfl, pure_bind, run_nil]; rfl

/-- Legacy `exceedsJsonDepth_arr_empty`, restated (J1): `false` whenever the root depth `0` does not exceed the budget. -/
theorem exceedsJsonDepth_arr_empty (m : JsNum) (h : (JsNum.gt (.int 0) m : JsResult ε Bool) = pure false) :
    exceedsJsonDepth (ε := ε) (.arr []) m = pure false := by
  rw [exceeds_root, h, pure_bind]
  rw [show push (ε := ε) [] { value := .arr [], depth := .int 0 } = pure [] from rfl, pure_bind, run_nil]; rfl

/-- Legacy `exceedsJsonDepth_obj_empty`, restated (J1). -/
theorem exceedsJsonDepth_obj_empty (m : JsNum) (h : (JsNum.gt (.int 0) m : JsResult ε Bool) = pure false) :
    exceedsJsonDepth (ε := ε) (.obj []) m = pure false := by
  rw [exceeds_root, h, pure_bind]
  rw [show push (ε := ε) [] { value := .obj [], depth := .int 0 } = pure [] from rfl, pure_bind, run_nil]; rfl

/-- J1 witness: a negative budget exceeds at the root (Node: `exceedsJsonDepth([], -1)` is `true`). -/
theorem exceedsJsonDepth_arr_empty_neg : exceedsJsonDepth (ε := ε) (.arr []) (.int (-1)) = pure true := by
  rw [exceeds_root]; rfl

/-- The loop pushes children: one level of nesting against a zero budget exceeds (Node: `exceedsJsonDepth([[]], 0)` is
`true`). -/
theorem exceedsJsonDepth_nested_zero : exceedsJsonDepth (ε := ε) (.arr [.arr []]) (.int 0) = pure true := by
  rw [exceeds_root]
  show (push (ε := ε) [] { value := .arr [.arr []], depth := .int 0 } >>= fun s => Loop.run (body (ε := ε) (.int 0)) s >>= after) = pure true
  rw [show push (ε := ε) [] { value := .arr [.arr []], depth := .int 0 } = pure [{ value := .arr [], depth := .int 1 }] from rfl,
    pure_bind, Loop.run_unfold, show [({ value := .arr [], depth := .int 1 } : Frame)] = [] ++ [{ value := .arr [], depth := .int 1 }] from rfl,
    body_snoc]
  rfl

/-- J6 witness: an `other` object within budget is a model failure (JavaScript: `Object.keys(new Date())` is `[]`, so
`false`). -/
theorem exceedsJsonDepth_other_fails (m : JsNum) (h : (JsNum.gt (.int 0) m : JsResult ε Bool) = pure false) :
    exceedsJsonDepth (ε := ε) (.other .object) m = failModel .unsupported := by
  rw [exceeds_root, h, pure_bind]; rfl

/-! ## Monotonicity in the budget (legacy `exceedsJsonDepthRec_mono`, `exceedsJsonDepth_mono`) -/

/-- At budget `+∞` the loop never returns `true`, at any fuel. -/
theorem runSpec_posInf : ∀ k s x, Loop.runSpec (body (ε := ε) .posInf) k s ≠ pure (.ret true, x) := by
  intro k
  induction k with
  | zero => intro s x h; cases h
  | succ k ih =>
    intro s x h
    rcases stack_cases s with rfl | ⟨st, f, rfl⟩
    · rw [Loop.runSpec, body_nil, pure_bind] at h; simp at h
    · rw [Loop.runSpec, body_snoc, gt_posInf, pure_bind] at h
      obtain ⟨step, hstep, hk⟩ := (bind_eq_pure_iff _ _ _).mp h
      simp only [Bool.false_eq_true, ite_false] at hstep
      obtain ⟨s', _, hs⟩ := (bind_eq_pure_iff _ _ _).mp hstep
      simp only [pure_inj] at hs
      subst hs
      exact ih s' x hk

/-- The invariant, at a given fuel: the smaller budget pops the same frames and pushes the same children until it stops
early with `true`. -/
theorem runSpec_mono (m1 m2 : JsNum)
    (hle : (JsNum.le m1 m2 : JsResult ε Bool) = pure true) (hm2 : m2 ≠ .posInf) :
    ∀ k s x, Loop.runSpec (body (ε := ε) m2) k s = pure (.ret true, x) →
      ∃ y, Loop.runSpec (body (ε := ε) m1) k s = pure (.ret true, y) := by
  intro k
  induction k with
  | zero => intro s x h; cases h
  | succ k ih =>
    intro s x h
    rcases stack_cases s with rfl | ⟨st, f, rfl⟩
    · rw [Loop.runSpec, body_nil, pure_bind] at h; simp at h
    · rw [Loop.runSpec, body_snoc] at h
      obtain ⟨step, hstep, hk⟩ := (bind_eq_pure_iff _ _ _).mp h
      obtain ⟨g2, hg2, hK2⟩ := (bind_eq_pure_iff _ _ _).mp hstep
      have exit : (JsNum.gt f.depth m1 : JsResult ε Bool) = pure true →
          ∃ y, Loop.runSpec (body (ε := ε) m1) (k + 1) (st ++ [f]) = pure (.ret true, y) := by
        intro hg1
        exact ⟨st, by rw [Loop.runSpec, body_snoc, hg1]; rfl⟩
      cases g2 with
      | true => exact exit (lt_of_le_lt m1 m2 f.depth hle hg2)
      | false =>
        obtain ⟨g1, hg1⟩ := lt_total_of_le m1 m2 f.depth hle hm2 hg2
        cases g1 with
        | true => exact exit hg1
        | false =>
          simp only [Bool.false_eq_true, ite_false] at hK2
          obtain ⟨s', hp, hs⟩ := (bind_eq_pure_iff _ _ _).mp hK2
          simp only [pure_inj] at hs
          subst hs
          obtain ⟨y, hy⟩ := ih s' x hk
          refine ⟨y, ?_⟩
          rw [Loop.runSpec, body_snoc, show (JsNum.gt f.depth m1 : JsResult ε Bool) = pure false from hg1,
            pure_bind]
          simp only [Bool.false_eq_true, ite_false, hp, pure_bind]
          exact hy

/-- **The stack invariant** (legacy `exceedsJsonDepthRec_mono`, restated over the loop, J5): from the same stack, if the
loop at the larger budget `m2` returns `true`, the loop at the smaller budget `m1` returns `true`, for every pair of
JS-number budgets with `m1 <= m2`. The loop at `+∞` never returns `true` (`runSpec_posInf`), which discharges the `frac`
budget (`frac <= m2` forces `m2 = +∞`); both runs are their `runSpec` at the fuel `mu s + 1` (the measure). -/
theorem exceedsJsonDepth_stack_mono (m1 m2 : JsNum) (hle : (JsNum.le m1 m2 : JsResult ε Bool) = pure true)
    (s x : List Frame) (h : Loop.run (body (ε := ε) m2) s = pure (.ret true, x)) :
    ∃ y, Loop.run (body (ε := ε) m1) s = pure (.ret true, y) := by
  rw [run_eq_fuel] at h ⊢
  by_cases hm2 : m2 = .posInf
  · subst hm2; exact absurd h (runSpec_posInf _ s x)
  exact runSpec_mono m1 m2 hle hm2 _ s x h

/-- The function returns `true` only through a `return true` outcome of the loop. -/
theorem true_of_run (m : JsNum) (s : List Frame)
    (h : (Loop.run (body (ε := ε) m) s >>= after) = pure true) : ∃ x, Loop.run (body (ε := ε) m) s = pure (.ret true, x) := by
  obtain ⟨⟨c, x⟩, hr, ha⟩ := (bind_eq_pure_iff _ _ _).mp h
  cases c with
  | ret r => simp [after] at ha; subst ha; exact ⟨x, hr⟩
  | _ => simp [after] at ha

/-- Legacy `exceedsJsonDepth_mono`: the stack invariant at the one-frame stack `[⟨root, 0⟩]`. -/
theorem exceedsJsonDepth_mono (root : Unknown) (m1 m2 : JsNum)
    (hle : (JsNum.le m1 m2 : JsResult ε Bool) = pure true)
    (h2 : exceedsJsonDepth (ε := ε) root m2 = pure true) :
    exceedsJsonDepth (ε := ε) root m1 = pure true := by
  rw [unfold_eq] at h2 ⊢
  obtain ⟨x, hx⟩ := true_of_run m2 _ h2
  obtain ⟨y, hy⟩ := exceedsJsonDepth_stack_mono m1 m2 hle _ x hx
  rw [hy]; rfl

end TsLeanProofs.IterativeJsonDepthGuard
