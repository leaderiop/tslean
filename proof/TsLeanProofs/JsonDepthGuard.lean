import TsLean
import TsLeanCorpus.Apps.JsonDepthGuard

/-!
# JsonDepthGuard — proofs over the GENERATED corpus (T-P2-23)

Theorems about the emitted `TsLeanCorpus.Apps.JsonDepthGuard` (`fixtures/apps/json-depth-guard.ts`): the recursive
`exceedsJsonDepthRec value maxDepth depth` and its entry point `exceedsJsonDepth root maxDepth`, which T-P2-11h found
refused (TSL-E101) and T-P0-45 brought into the corpus over the `unknown` carrier `TsLean.Unknown`.

## What is emitted (read first)

* `exceedsJsonDepthRec` is a `partial_fixpoint` over `JsResult ε Bool`: Lean exposes its unfolding equation
  (`exceedsJsonDepthRec.eq_def`) and fixpoint induction, no computation rule and no termination proof. Everything here is
  derived from the unfolding equation and from strong induction on the size of the (finite, hence acyclic) Lean value.
  The `Array.isArray(value)` guard is a `match` on the carrier's constructor (T-P0-76), so the array arm has an equation
  of its own (`exceedsJsonDepthRec.eq_1`, read by `rec_arr`), with no `asArr` extraction to discharge.
* `depth > maxDepth` is `JsNum.gt depth maxDepth` (= `JsNum.lt maxDepth depth`), a JS comparison: `false` when either
  side is NaN, a model fault for an erased `frac` against an integer. No trichotomy or `omega` on `JsNum`; the budget
  premises are JS outcomes (`... = pure true|false`).
* `.some(...)` over the elements of an array and over `Object.values` of a plain object is the facade's `Array.someM`
  (interpreted, ADR-EL-010), so the recursive call inside the callback is provable with NO hypothesis; no external is
  called anywhere in the module.
* `depth + 1` is `JsNum.add depth (JsNum.int 1)`: exact on safe integers, a model fault past `2^53 - 1`.

## Divergences from the legacy theorems (J1-J5, `.plan/reports/P2-proof-port/T-P2-11h.md`, Node-checked; J6 new)

* J1: the budget is a JS number. A negative budget exceeds at the root (`exceedsJsonDepth_arr_empty_neg`; Node:
  `exceedsJsonDepth([], -1)` is `true`), a NaN budget never does (`exceedsJsonDepth_arr_empty_nan`). The legacy
  `_arr_empty`/`_obj_empty` statements for "every `maxDepth : Nat`" carry the premise `JsNum.gt 0 maxDepth = pure false`.
* J2/J3: sparse arrays and cyclic values are not Lean values (the carrier's arrays are dense lists, its values finite
  trees), so the theorems are about dense, acyclic values, stated as such by the type; the Node witnesses stay in the
  report.
* J4: the recursion overflows the JS stack on deep payloads (`RangeError`); the Lean model has no stack limit. Recorded,
  not proved.
* J6 (new): an `other` object (a `Date`, a `Map`) passes the plain-object test, and JavaScript's `Object.values` of it
  is `[]` (so `false`); the carrier does not model its properties, so the model FAILS (`exceedsJsonDepth_other_fails`):
  sound, but not the JS answer.
* `exceedsJsonDepthRec_mono` holds for EVERY `JsNum` budget pair and depth, NaN and `frac` included, with no extra
  premise: the `frac` cases are discharged by computation (`rec_posInf_never_true`), not assumed away.
-/

namespace TsLeanProofs.JsonDepthGuard

open TsLean TsLean.Spec TsLeanCorpus.Apps.JsonDepthGuard

attribute [local simp] TsLean.Spec.pure_inj

/-! ## JsNum facts (by cases on the five constructors) -/

/-- A model fault is not a normal completion. -/
theorem failModel_ne_pure {ε α : Type} (e : ModelError) (a : α) : (failModel e : JsResult ε α) ≠ pure a := by
  intro h; cases h

/-- `<` respects a `<=` on its left operand (every outcome a JS `true`; NaN and `frac` premises are contradictory). -/
theorem lt_of_le_lt {ε : Type} (a b c : JsNum)
    (h1 : (JsNum.le a b : JsResult ε Bool) = pure true)
    (h2 : (JsNum.lt b c : JsResult ε Bool) = pure true) :
    (JsNum.lt a c : JsResult ε Bool) = pure true := by
  replace h1 := congrArg TsLean.run h1
  replace h2 := congrArg TsLean.run h2
  suffices h : TsLean.run (JsNum.lt a c : JsResult ε Bool) = TsLean.run (pure true : JsResult ε Bool) from
    congrArg ExceptT.mk h
  cases a <;> cases b <;> cases c <;>
    simp_all [TsLean.run, JsNum.le, JsNum.lt, failModel, pure, ExceptT.pure, ExceptT.mk, ExceptT.run] <;> omega

/-- `<` off the erased `frac` always returns a boolean. -/
theorem lt_ok {ε : Type} (a b : JsNum) (ha : ∀ v, a ≠ .frac v) (hb : ∀ v, b ≠ .frac v) :
    ∃ x, (JsNum.lt a b : JsResult ε Bool) = pure x := by
  cases a <;> cases b <;> first | exact absurd rfl (ha _) | exact absurd rfl (hb _) | exact ⟨_, rfl⟩

/-- `depth + 1` off `frac` never produces `frac`. -/
theorem add_one_ne_frac {ε : Type} (d d' : JsNum) (hd : ∀ v, d ≠ .frac v)
    (h : (JsNum.add d (JsNum.int 1) : JsResult ε JsNum) = pure d') : (∀ v, d' ≠ .frac v) := by
  cases d with
  | frac v => exact absurd rfl (hd v)
  | int i =>
    simp only [JsNum.add] at h
    split at h
    · simp at h; subst h; simp
    · cases h
  | negZero => rw [show (JsNum.add .negZero (.int 1) : JsResult ε JsNum) = pure (.int 1) from rfl] at h; cases h; simp
  | _ => simp [JsNum.add] at h; subst h; simp

/-- `frac <= m` holds only for `m = +∞`. -/
theorem frac_le_true {ε : Type} (f : Fraction) (m : JsNum) (h : (JsNum.le (.frac f) m : JsResult ε Bool) = pure true) :
    m = .posInf := by
  cases m <;> first | rfl | (simp [JsNum.le] at h; done) | exact absurd h (failModel_ne_pure _ _)

/-- `m <= -∞` holds only for `m = -∞`. -/
theorem le_negInf_true {ε : Type} (m : JsNum) (h : (JsNum.le m .negInf : JsResult ε Bool) = pure true) :
    m = .negInf := by
  cases m <;> first | rfl | (simp [JsNum.le] at h; done) | exact absurd h (failModel_ne_pure _ _)

/-! ## Unfolding lemmas, one per kind of value -/

/-- The callback the emitted `.some(...)` runs on a child, at budget `m` and parent depth `d`. -/
abbrev child {ε : Type} (m d : JsNum) (c : Unknown) : JsResult ε Bool :=
  JsNum.add d (JsNum.int 1) >>= fun d' => exceedsJsonDepthRec c m d'

theorem rec_arr {ε : Type} (xs : List Unknown) (m d : JsNum) :
    (exceedsJsonDepthRec (.arr xs) m d : JsResult ε Bool) =
      (JsNum.gt d m >>= fun g => if g then pure true else Array.someM (child m d) xs) := by
  rw [exceedsJsonDepthRec.eq_1]; rfl

theorem rec_obj {ε : Type} (fs : List (JsString × Unknown)) (m d : JsNum) :
    (exceedsJsonDepthRec (.obj fs) m d : JsResult ε Bool) =
      (JsNum.gt d m >>= fun g => if g then pure true else Array.someM (child m d) (fs.map (·.2))) := by
  rw [exceedsJsonDepthRec.eq_def]; rfl

theorem rec_other_object {ε : Type} (m d : JsNum) :
    (exceedsJsonDepthRec (.other .object) m d : JsResult ε Bool) =
      (JsNum.gt d m >>= fun g => if g then pure true else failModel .unsupported) := by
  rw [exceedsJsonDepthRec.eq_def]; rfl

/-- A value that is neither an array nor an object (null, undefined, a boolean, a number, a string, a function, a
symbol, a bigint): the result is exactly the depth test. -/
theorem rec_leaf {ε : Type} (v : Unknown) (m d : JsNum)
    (hv : (∀ xs, v ≠ .arr xs) ∧ (∀ fs, v ≠ .obj fs) ∧ v ≠ .other .object) :
    (exceedsJsonDepthRec v m d : JsResult ε Bool) = JsNum.gt d m := by
  have hk : (fun g : Bool => (if g then pure true else pure false : JsResult ε Bool)) = pure := by
    funext g; cases g <;> rfl
  rw [exceedsJsonDepthRec.eq_def]
  cases v with
  | arr xs => exact absurd rfl (hv.1 xs)
  | obj fs => exact absurd rfl (hv.2.1 fs)
  | other t =>
    cases t with
    | object => exact absurd rfl hv.2.2
    | _ => conv => rhs; rw [← bind_pure (JsNum.gt d m)]
           rw [← hk]; rfl
  | _ => conv => rhs; rw [← bind_pure (JsNum.gt d m)]
         rw [← hk]; rfl

/-! ## Legacy theorems: the leaves (1-4) -/

/-- Legacy `exceedsJsonDepthRec_leaf_null`: the JS comparison `depth > maxDepth`, for every `JsNum` pair. -/
theorem exceedsJsonDepthRec_leaf_null {ε : Type} (m d : JsNum) :
    (exceedsJsonDepthRec .null m d : JsResult ε Bool) = JsNum.gt d m :=
  rec_leaf _ m d ⟨by simp, by simp, by simp⟩

/-- Legacy `exceedsJsonDepthRec_leaf_bool`. -/
theorem exceedsJsonDepthRec_leaf_bool {ε : Type} (b : Bool) (m d : JsNum) :
    (exceedsJsonDepthRec (.bool b) m d : JsResult ε Bool) = JsNum.gt d m :=
  rec_leaf _ m d ⟨by simp, by simp, by simp⟩

/-- Legacy `exceedsJsonDepthRec_leaf_num`: the payload is never inspected, so no premise on it. -/
theorem exceedsJsonDepthRec_leaf_num {ε : Type} (n : JsNum) (m d : JsNum) :
    (exceedsJsonDepthRec (.num n) m d : JsResult ε Bool) = JsNum.gt d m :=
  rec_leaf _ m d ⟨by simp, by simp, by simp⟩

/-- Legacy `exceedsJsonDepthRec_leaf_str`. -/
theorem exceedsJsonDepthRec_leaf_str {ε : Type} (s : JsString) (m d : JsNum) :
    (exceedsJsonDepthRec (.str s) m d : JsResult ε Bool) = JsNum.gt d m :=
  rec_leaf _ m d ⟨by simp, by simp, by simp⟩

/-- `undefined` is a leaf too (absent from the legacy statement set). -/
theorem exceedsJsonDepthRec_leaf_undef {ε : Type} (m d : JsNum) :
    (exceedsJsonDepthRec .undef m d : JsResult ε Bool) = JsNum.gt d m :=
  rec_leaf _ m d ⟨by simp, by simp, by simp⟩

/-! ## Legacy theorems: empty containers at the entry point (5-6), with the J1 premise and witnesses -/

/-- The entry point is the recursion at depth `0`. -/
theorem exceedsJsonDepth_eq {ε : Type} (root : Unknown) (m : JsNum) :
    (exceedsJsonDepth root m : JsResult ε Bool) = exceedsJsonDepthRec root m (.int 0) := by
  simp [exceedsJsonDepth]

/-- Legacy `exceedsJsonDepth_arr_empty`, restated (J1): `false` whenever the root depth `0` does not exceed the budget. -/
theorem exceedsJsonDepth_arr_empty {ε : Type} (m : JsNum)
    (h : (JsNum.gt (.int 0) m : JsResult ε Bool) = pure false) :
    (exceedsJsonDepth (.arr []) m : JsResult ε Bool) = pure false := by
  rw [exceedsJsonDepth_eq, rec_arr, h]; rfl

/-- Legacy `exceedsJsonDepth_obj_empty`, restated (J1). -/
theorem exceedsJsonDepth_obj_empty {ε : Type} (m : JsNum)
    (h : (JsNum.gt (.int 0) m : JsResult ε Bool) = pure false) :
    (exceedsJsonDepth (.obj []) m : JsResult ε Bool) = pure false := by
  rw [exceedsJsonDepth_eq, rec_obj, h]; rfl

/-- The legacy `Nat` reading of the premise: every non-negative integer budget. -/
theorem exceedsJsonDepth_arr_empty_nat {ε : Type} (k : Nat) :
    (exceedsJsonDepth (.arr []) (.int k) : JsResult ε Bool) = pure false :=
  exceedsJsonDepth_arr_empty _ (by simp [JsNum.gt, JsNum.lt])

/-- J1 witness: a negative budget exceeds at the root (Node: `exceedsJsonDepth([], -1)` is `true`). -/
theorem exceedsJsonDepth_arr_empty_neg {ε : Type} :
    (exceedsJsonDepth (.arr []) (.int (-1)) : JsResult ε Bool) = pure true := by
  rw [exceedsJsonDepth_eq, rec_arr]; rfl

/-- J1 witness for objects (Node: `exceedsJsonDepth({}, -1)` is `true`). -/
theorem exceedsJsonDepth_obj_empty_neg {ε : Type} :
    (exceedsJsonDepth (.obj []) (.int (-1)) : JsResult ε Bool) = pure true := by
  rw [exceedsJsonDepth_eq, rec_obj]; rfl

/-- J1 witness: a NaN budget is never exceeded (`0 > NaN` is `false`; Node: `exceedsJsonDepth([], NaN)` is `false`). -/
theorem exceedsJsonDepth_arr_empty_nan {ε : Type} :
    (exceedsJsonDepth (.arr []) .nan : JsResult ε Bool) = pure false :=
  exceedsJsonDepth_arr_empty _ rfl

/-- J6 witness: an `other` object within budget is a model failure (JavaScript: `Object.values(new Date())` is `[]`,
so `false`). -/
theorem exceedsJsonDepth_other_fails {ε : Type} (m : JsNum)
    (h : (JsNum.gt (.int 0) m : JsResult ε Bool) = pure false) :
    (exceedsJsonDepth (.other .object) m : JsResult ε Bool) = failModel .unsupported := by
  rw [exceedsJsonDepth_eq, rec_other_object, h]; rfl

/-- One level of nesting against a zero budget exceeds (`exceedsJsonDepth([[]], 0)` is `true`). -/
theorem exceedsJsonDepth_nested_zero {ε : Type} :
    (exceedsJsonDepth (.arr [.arr []]) (.int 0) : JsResult ε Bool) = pure true := by
  rw [exceedsJsonDepth_eq, rec_arr]
  show (Array.someM (child (.int 0) (.int 0)) [.arr []] : JsResult ε Bool) = pure true
  simp only [Array.someM, child]
  rw [show (JsNum.add (.int 0) (.int 1) : JsResult ε JsNum) = pure (.int 1) from rfl, pure_bind, rec_arr]
  rfl

/-! ## Monotonicity in the budget (legacy 7-8) -/

/-- Strong induction on the size of a (finite) `Unknown` value. -/
theorem unknown_size_ind (P : Unknown → Prop)
    (step : ∀ v, (∀ w, sizeOf w < sizeOf v → P w) → P v) : ∀ v, P v := by
  suffices h : ∀ k v, sizeOf v < k → P v from fun v => h _ v (Nat.lt_succ_self _)
  intro k
  induction k with
  | zero => intro v h; omega
  | succ k ih =>
    intro v hv
    exact step v (fun w hw => ih w (by omega))

theorem sizeOf_arr_mem {c : Unknown} {xs : List Unknown} (h : c ∈ xs) : sizeOf c < sizeOf (Unknown.arr xs) := by
  have := List.sizeOf_lt_of_mem h
  simp only [Unknown.arr.sizeOf_spec]; omega

theorem sizeOf_obj_mem {c : Unknown} {fs : List (JsString × Unknown)} (h : c ∈ fs.map (·.2)) :
    sizeOf c < sizeOf (Unknown.obj fs) := by
  obtain ⟨p, hp, rfl⟩ := List.mem_map.mp h
  have := List.sizeOf_lt_of_mem hp
  have hp2 : sizeOf p.2 < sizeOf p := by cases p; simp; omega
  simp only [Unknown.obj.sizeOf_spec]; omega

/-- `.some(...)` transports a pointwise "success, and `true` stays `true`" relation between two callbacks. -/
theorem someM_mono {ε α : Type} (f1 f2 : α → JsResult ε Bool) (xs : List α)
    (hpt : ∀ c ∈ xs, ∀ b, f2 c = pure b → ∃ b', f1 c = pure b' ∧ (b = true → b' = true)) :
    ∀ b, Array.someM f2 xs = pure b → ∃ b', Array.someM f1 xs = pure b' ∧ (b = true → b' = true) := by
  induction xs with
  | nil => intro b h; exact ⟨false, rfl, by simp [Array.someM] at h; intro hb; subst hb; cases h⟩
  | cons c cs ih =>
    intro b h
    simp only [Array.someM] at h ⊢
    obtain ⟨h2, hc2, hk⟩ := (bind_eq_pure_iff _ _ _).mp h
    obtain ⟨h1, hc1, himp⟩ := hpt c (List.mem_cons_self) h2 hc2
    rw [hc1, pure_bind]
    cases h1 with
    | true => exact ⟨true, rfl, fun _ => rfl⟩
    | false =>
      cases h2 with
      | true => exact absurd (himp rfl) (by simp)
      | false =>
        simp only [Bool.false_eq_true, ↓reduceIte] at hk ⊢
        exact ih (fun c' hc' => hpt c' (List.mem_cons_of_mem _ hc')) b hk

/-- `.some(...)` of a callback that never returns `true` never returns `true`. -/
theorem someM_never_true {ε α : Type} (f : α → JsResult ε Bool) (xs : List α)
    (hpt : ∀ c ∈ xs, f c ≠ pure true) : Array.someM f xs ≠ pure true := by
  induction xs with
  | nil => simp [Array.someM]
  | cons c cs ih =>
    intro h
    simp only [Array.someM] at h
    obtain ⟨hc, hfc, hk⟩ := (bind_eq_pure_iff _ _ _).mp h
    cases hc with
    | true => exact hpt c List.mem_cons_self hfc
    | false =>
      simp only [Bool.false_eq_true, ↓reduceIte] at hk
      exact ih (fun c' hc' => hpt c' (List.mem_cons_of_mem _ hc')) hk

/-- With a budget of `+∞` nothing ever exceeds: `d > +∞` is `false` for every `d` (NaN and `frac` included). -/
theorem rec_posInf_never_true {ε : Type} (v : Unknown) (d : JsNum) :
    (exceedsJsonDepthRec v .posInf d : JsResult ε Bool) ≠ pure true := by
  revert d
  refine unknown_size_ind (fun v => ∀ d, (exceedsJsonDepthRec v .posInf d : JsResult ε Bool) ≠ pure true) ?_ v
  intro v ih d
  have hgt : (JsNum.gt d .posInf : JsResult ε Bool) = pure false := by cases d <;> rfl
  have hchild : ∀ c, sizeOf c < sizeOf v → (child .posInf d c : JsResult ε Bool) ≠ pure true := by
    intro c hc h
    obtain ⟨d', _, hr⟩ := (bind_eq_pure_iff _ _ _).mp h
    exact ih c hc d' hr
  cases v with
  | arr xs =>
    rw [rec_arr, hgt, pure_bind]
    exact someM_never_true _ _ (fun c hc => hchild c (sizeOf_arr_mem hc))
  | obj fs =>
    rw [rec_obj, hgt, pure_bind]
    exact someM_never_true _ _ (fun c hc => hchild c (sizeOf_obj_mem hc))
  | other t =>
    cases t with
    | object => rw [rec_other_object, hgt]; intro h; cases h
    | _ => rw [rec_leaf _ _ _ ⟨by simp, by simp, by simp⟩, hgt]; simp
  | _ => rw [rec_leaf _ _ _ ⟨by simp, by simp, by simp⟩, hgt]; simp

/-- The invariant behind monotonicity: off `frac`, if the walk at the larger budget `m2` returns `b`, the walk at the
smaller budget `m1` returns some `b'` with `b → b'` (it can only stop earlier with `true`). -/
theorem rec_mono_core {ε : Type} (m1 m2 : JsNum) (hm1 : ∀ v, m1 ≠ .frac v)
    (hle : (JsNum.le m1 m2 : JsResult ε Bool) = pure true) (v : Unknown) :
    ∀ d, (∀ v, d ≠ .frac v) → ∀ b, (exceedsJsonDepthRec v m2 d : JsResult ε Bool) = pure b →
      ∃ b', (exceedsJsonDepthRec v m1 d : JsResult ε Bool) = pure b' ∧ (b = true → b' = true) := by
  refine unknown_size_ind (fun v => ∀ d, (∀ v, d ≠ .frac v) → ∀ b,
      (exceedsJsonDepthRec v m2 d : JsResult ε Bool) = pure b →
      ∃ b', (exceedsJsonDepthRec v m1 d : JsResult ε Bool) = pure b' ∧ (b = true → b' = true)) ?_ v
  intro v ih d hd b h
  -- the children, pointwise
  have hchild : ∀ c, sizeOf c < sizeOf v → ∀ b, (child m2 d c : JsResult ε Bool) = pure b →
      ∃ b', (child m1 d c : JsResult ε Bool) = pure b' ∧ (b = true → b' = true) := by
    intro c hc b hb
    obtain ⟨d', hadd, hr⟩ := (bind_eq_pure_iff _ _ _).mp hb
    obtain ⟨b', hr1, himp⟩ := ih c hc d' (add_one_ne_frac d d' hd hadd) b hr
    exact ⟨b', by simp only [child, hadd, pure_bind, hr1], himp⟩
  obtain ⟨g1, hg1⟩ := lt_ok (ε := ε) m1 d hm1 hd
  -- `JsNum.gt d m` is `JsNum.lt m d`
  have hgt1 : (JsNum.gt d m1 : JsResult ε Bool) = pure g1 := hg1
  -- the step, shared by the three kinds of value
  have hstep : ∀ (K1 K2 : Bool → JsResult ε Bool),
      (exceedsJsonDepthRec v m1 d : JsResult ε Bool) = (JsNum.gt d m1 >>= K1) →
      (exceedsJsonDepthRec v m2 d : JsResult ε Bool) = (JsNum.gt d m2 >>= K2) →
      K1 true = pure true → K2 true = pure true →
      (K2 false = pure b → ∃ b', K1 false = pure b' ∧ (b = true → b' = true)) →
      ∃ b', (exceedsJsonDepthRec v m1 d : JsResult ε Bool) = pure b' ∧ (b = true → b' = true) := by
    intro K1 K2 e1 e2 k1 k2 hk
    rw [e1, hgt1, pure_bind]
    cases g1 with
    | true => exact ⟨true, k1, fun _ => rfl⟩
    | false =>
      rw [e2] at h
      obtain ⟨g2, hg2, hK2⟩ := (bind_eq_pure_iff _ _ _).mp h
      cases g2 with
      | true =>
        have := lt_of_le_lt (ε := ε) m1 m2 d hle hg2
        rw [show (JsNum.lt m1 d : JsResult ε Bool) = pure false from hg1] at this
        simp at this
      | false => exact hk hK2
  cases v with
  | arr xs =>
    refine hstep _ _ (rec_arr xs m1 d) (rec_arr xs m2 d) rfl rfl ?_
    intro hK2
    exact someM_mono _ _ xs (fun c hc => hchild c (sizeOf_arr_mem hc)) b hK2
  | obj fs =>
    refine hstep _ _ (rec_obj fs m1 d) (rec_obj fs m2 d) rfl rfl ?_
    intro hK2
    exact someM_mono _ _ _ (fun c hc => hchild c (sizeOf_obj_mem hc)) b hK2
  | other t =>
    cases t with
    | object =>
      refine hstep _ _ (rec_other_object m1 d) (rec_other_object m2 d) rfl rfl ?_
      intro hK2; cases hK2
    | _ =>
      refine hstep (fun g => pure g) (fun g => pure g) ?_ ?_ rfl rfl ?_
      · rw [rec_leaf _ _ _ ⟨by simp, by simp, by simp⟩, bind_pure]
      · rw [rec_leaf _ _ _ ⟨by simp, by simp, by simp⟩, bind_pure]
      · intro hK2; exact ⟨false, rfl, fun hb => by subst hb; simp at hK2⟩
  | _ =>
    refine hstep (fun g => pure g) (fun g => pure g) ?_ ?_ rfl rfl ?_
    · rw [rec_leaf _ _ _ ⟨by simp, by simp, by simp⟩, bind_pure]
    · rw [rec_leaf _ _ _ ⟨by simp, by simp, by simp⟩, bind_pure]
    · intro hK2; exact ⟨false, rfl, fun hb => by subst hb; simp at hK2⟩

/-- Legacy `exceedsJsonDepthRec_mono`: a smaller budget exceeds whenever a larger one does, for every value, every
depth and every pair of JS-number budgets with `m1 <= m2` (a NaN budget makes the premise false). The legacy `Nat`
recursion needed no case split; here the erased-`frac` and `frac`-depth corners are discharged by computation. -/
theorem exceedsJsonDepthRec_mono {ε : Type} (v : Unknown) (m1 m2 d : JsNum)
    (hle : (JsNum.le m1 m2 : JsResult ε Bool) = pure true)
    (h2 : (exceedsJsonDepthRec v m2 d : JsResult ε Bool) = pure true) :
    (exceedsJsonDepthRec v m1 d : JsResult ε Bool) = pure true := by
  by_cases hm1 : ∃ f, m1 = .frac f
  · obtain ⟨f, rfl⟩ := hm1
    exact absurd h2 (by rw [frac_le_true f m2 hle]; exact rec_posInf_never_true v d)
  by_cases hd : ∃ f, d = .frac f
  · obtain ⟨f, rfl⟩ := hd
    -- `frac > m2`: a fault for an integer `m2`, `false` for `+∞`/NaN, `true` only for `-∞`
    cases m2 with
    | negInf => rw [le_negInf_true m1 hle]; exact h2
    | posInf => exact absurd h2 (rec_posInf_never_true v (.frac f))
    | nan => cases m1 <;> simp [JsNum.le] at hle <;> cases hle
    | int k =>
      exfalso
      rw [exceedsJsonDepthRec.eq_def] at h2
      exact absurd h2 (by intro h; cases h)
    | negZero =>
      exfalso
      rw [exceedsJsonDepthRec.eq_def] at h2
      exact absurd h2 (by intro h; cases h)
    | frac =>
      exfalso
      rw [exceedsJsonDepthRec.eq_def] at h2
      exact absurd h2 (by intro h; cases h)
  obtain ⟨b', h1, himp⟩ := rec_mono_core m1 m2 (fun f h => hm1 ⟨f, h⟩) hle v d (fun f h => hd ⟨f, h⟩) true h2
  rw [h1, himp rfl]

/-- Legacy `exceedsJsonDepth_mono`: the entry point (depth `0`). -/
theorem exceedsJsonDepth_mono {ε : Type} (root : Unknown) (m1 m2 : JsNum)
    (hle : (JsNum.le m1 m2 : JsResult ε Bool) = pure true)
    (h2 : (exceedsJsonDepth root m2 : JsResult ε Bool) = pure true) :
    (exceedsJsonDepth root m1 : JsResult ε Bool) = pure true := by
  rw [exceedsJsonDepth_eq] at h2 ⊢
  exact exceedsJsonDepthRec_mono root m1 m2 _ hle h2

end TsLeanProofs.JsonDepthGuard
