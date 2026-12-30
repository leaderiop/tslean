import TsLean
import TsLeanCorpus.Apps.FieldPathShape

/-!
# FieldPathShape — proofs over the GENERATED corpus (T-P2-11i)

Theorems about the emitted `TsLeanCorpus.Apps.FieldPathShape` functions
(INV-PILOT-005; fixtures/apps/field-path-shape.ts): `FieldPath.ts`'s spec-shape
containment order (`samePath`, `isStrictPrefix`, `compareShapes`) and its
constructor half (`parseFieldPath`, `shapeOf`, `compareFieldPaths`).

## What is emitted (read first)

* `Record_SpecShape` is the canonical shape `{ path : List JsString, reach :
  JsNum }`; `Containment` is `JsString` (an enum: coarse shape, so every
  statement reads the answer from the FIELD value `JsString.ofUtf16 "Equal"`,
  never from a Lean type).
* `samePath`/`isStrictPrefix` call `readonlyArray.every((segment, i) => ..)`
  whose callback takes the INDEX; it is emitted as the facade's
  `TsLean.Array.everyIdxM` (JS `Array.prototype.every` passing the index as
  `JsNum.int k`, ECMA-262 §23.1.3.5), and `shapeOf`'s `segments.slice(0, -1)`
  as `TsLean.Array.slice` (T-P2-30).  The module calls no external, so no
  theorem here takes a premise about one (T-P2-11i stated them under the named
  premises `ExtEvery`/`ExtSlice`, now gone).
* All corpus functions here are generic in the fault type `ε` (nothing throws),
  and so is every statement.  The only fault source
  is the erased `frac` (`JsNum.strictEq`/`lt` on two `frac`s, or `frac` against
  an int).  The corpus is checked with `noUncheckedIndexedAccess` on (T-P6-27),
  so the index reads `b[i]` and `segments[segments.length - 1]` are
  option-typed and compared as options: an out-of-range read is `none`, not a
  model fault (`shapeOf` on an empty split no longer faults).
* `reach` is a `JsNum`: NaN and `frac` are representable, so the legacy
  `Option Nat` order (`reachLt`) does not exist here.  No trichotomy or `omega`
  is used on `JsNum`; statements carry `≠ .nan` premises or case on the six
  constructors.

## Divergences from the legacy theorems (details in the T-P2-11i report)

* F1 (`compareShapes_refl`): FALSE without a premise.  `reach = NaN` gives
  `"BLessA"` (`compareShapes_nan_reach_refl`), `reach = frac` faults
  (`compareShapes_frac_reach_refl`).  The restated theorem assumes
  `reach ∉ {NaN, frac}`; TS-side `reach` is only ever `1` or `+Infinity` (via
  `shapeOf`, `shapeOf_reach`) but `compareShapes` is exported for any shape.
* F2 (`compareShapes_symm`): FALSE without a premise.  With `reach = NaN` on
  either side and equal paths BOTH orders answer `"BLessA"`
  (`compareShapes_nan_symm_fails`).  The restated theorem assumes neither reach
  is NaN (`frac` is allowed: it is symmetric, both orders fault or both order
  against an infinity consistently).
* F3 (`reachLt_asymm`): the legacy helper `reachLt : Option Nat → ..` is not
  emitted (the front-end keeps `reach : number`); its content is the asymmetry
  of the emitted `JsNum.lt` (`lt_asymm_of_ne`), stated for non-NaN operands.
* F4 (`samePath_symm`, `isStrictPrefix_not_both`): true and stronger: closed
  forms `samePath p q = pure (decide (p = q))` and `isStrictPrefix`.
-/

namespace TsLeanProofs.FieldPathShape

open TsLean TsLean.Spec TsLeanCorpus.Apps.FieldPathShape

attribute [local simp] TsLean.Spec.pure_inj

variable {ε : Type}

/-! ## Closed forms of `samePath` / `isStrictPrefix` -/

/-- The emitted callback of `samePath`/`isStrictPrefix` at element `x`, index
`i`, against the other path `q`. -/
private abbrev cb (q : List JsString) : JsString → JsNum → JsResult ε Bool :=
  fun (segment : JsString) (i : JsNum) => do
    pure (segment == TsLean.Array.getIndex q i)

theorem beq_dec (a b : JsString) : (a == b) = decide (a = b) := by
  by_cases h : a = b <;> simp [h]

/-- The emitted comparison of an option-typed index read against a string
(`noUncheckedIndexedAccess` on: `xs[i]` is `JsString | undefined`). -/
theorem some_beq_dec (a b : JsString) : (some a == some b) = decide (a = b) := by
  by_cases h : a = b <;> simp [h]

/-- `everyIdxFromM` with the emitted callback compares `xs` against `q` from
position `k`: it is the Boolean prefix test, provided the walk stays inside
`q`. -/
theorem everyIdxFromM_cb {q : List JsString} :
    ∀ (xs : List JsString) (k : Nat), k + xs.length ≤ q.length →
      TsLean.Array.everyIdxFromM (cb (ε := ε) q) k xs = pure (xs.isPrefixOf (q.drop k)) := by
  intro xs
  induction xs with
  | nil => intro k _; rfl
  | cons x xs ih =>
    intro k hk
    simp only [List.length_cons] at hk
    have hlt : k < q.length := by omega
    have hd : q.drop k = q[k] :: q.drop (k + 1) := List.drop_eq_getElem_cons hlt
    have hat : TsLean.Array.getIndex q (JsNum.int (k : Int)) = some q[k] := by
      have hk0 : (0 : Int) ≤ (k : Int) := Int.natCast_nonneg _
      have hkl : (k : Int) < (q.length : Int) := by exact_mod_cast hlt
      simp [TsLean.Array.getIndex, TsLean.Array.canonicalIndex?, hk0, hkl]
    have hcb : cb (ε := ε) q x (JsNum.int (k : Int)) = pure (x == q[k]) := by
      simp [cb, hat, beq_dec]
    simp only [TsLean.Array.everyIdxFromM, hcb, pure_bind, hd, List.isPrefixOf_cons_cons]
    by_cases hx : (x == q[k]) = true
    · simp only [hx, ite_true, Bool.true_and]
      exact ih (k + 1) (by omega)
    · have : (x == q[k]) = false := by simpa using hx
      simp [this]

/-- Closed form: `samePath p q` never faults, throws or diverges and is list
equality. -/
theorem samePath_eq (p q : List JsString) :
    samePath (ε := ε) p q = pure (decide (p = q)) := by
  unfold samePath
  have hl : (JsNum.strictEq (TsLean.Array.length p) (TsLean.Array.length q) :
      JsResult ε Bool) = pure (decide (p.length = q.length)) := by
    simp [TsLean.Array.length, JsNum.strictEq, Int.natCast_inj]
  rw [hl, pure_bind]
  by_cases hlen : p.length = q.length
  · simp only [hlen, decide_true, ite_true]
    show (do let r ← _; pure r : JsResult ε Bool) = _
    simp only [bind_pure, TsLean.Array.everyIdxM]
    have := everyIdxFromM_cb (ε := ε) (q := q) p 0 (by omega)
    rw [this]
    congr 1
    simp only [List.drop_zero]
    by_cases hpq : p = q
    · subst hpq; simp
    · have : ¬ (p.isPrefixOf q = true) := by
        intro h
        exact hpq ((List.isPrefixOf_iff_prefix.1 h).eq_of_length hlen)
      simp [hpq, this]
  · have hne : p ≠ q := fun h => hlen (by rw [h])
    simp [hlen, hne]

/-- Closed form of `isStrictPrefix`: strictly shorter and a prefix. -/
theorem isStrictPrefix_eq (s l : List JsString) :
    isStrictPrefix (ε := ε) s l = pure (decide (s.length < l.length) && s.isPrefixOf l) := by
  unfold isStrictPrefix
  have hl : (JsNum.lt (TsLean.Array.length s) (TsLean.Array.length l) :
      JsResult ε Bool) = pure (decide (s.length < l.length)) := by
    simp [TsLean.Array.length, JsNum.lt]
  rw [hl, pure_bind]
  by_cases hlen : s.length < l.length
  · simp only [hlen, decide_true, ite_true, Bool.true_and]
    show (do let r ← _; pure r : JsResult ε Bool) = _
    simp only [bind_pure, TsLean.Array.everyIdxM]
    rw [everyIdxFromM_cb (ε := ε) (q := l) s 0 (by omega)]
    simp
  · simp [hlen]

/-! ## Legacy theorems -/

/-- Proof-side vocabulary (not extracted): what `compareShapes` should say when
its operands are swapped. -/
def swapContainment (c : JsString) : JsString :=
  if c = JsString.ofUtf16 "ALessB" then JsString.ofUtf16 "BLessA"
  else if c = JsString.ofUtf16 "BLessA" then JsString.ofUtf16 "ALessB" else c

/-- Legacy `samePath_symm`, for every ε-free run and stronger: both sides are
`pure (decide (p = q))`, so the equality is one of results (faults included). -/
theorem samePath_symm (p q : List JsString) : samePath (ε := ε) p q = samePath (ε := ε) q p := by
  rw [samePath_eq, samePath_eq]
  congr 2
  exact propext ⟨Eq.symm, Eq.symm⟩

/-- Legacy `isStrictPrefix_not_both`: two paths cannot each be a strict prefix
of the other.  The premise is the ok-`true` outcome, the conclusion the
ok-`false` outcome. -/
theorem isStrictPrefix_not_both (p q : List JsString)
    (h : isStrictPrefix (ε := ε) p q = pure true) : isStrictPrefix (ε := ε) q p = pure false := by
  rw [isStrictPrefix_eq] at h ⊢
  have h' := Spec.pure_inj.1 h
  have hlt : p.length < q.length := by
    have := h'; simp only [Bool.and_eq_true, decide_eq_true_eq] at this; exact this.1
  simp [Nat.not_lt.2 (Nat.le_of_lt hlt)]

/-! ## The `JsNum` order on `reach` -/

/-- Legacy `reachLt_asymm`, over the emitted `JsNum.lt`: for two non-NaN
operands of which `a === b` does not hold, exactly one of `a < b`, `b < a` holds,
or (a fraction against an integer or a fraction) both directions fault. The
premise is `===` and not `a ≠ b`: `0` and `-0` are two values, and neither is
less than the other. -/
theorem lt_asymm_of_ne (a b : JsNum) (ha : a ≠ .nan) (hb : b ≠ .nan)
    (hab : (JsNum.strictEq a b : JsResult ε Bool) ≠ pure true) :
    (∃ x, (JsNum.lt a b : JsResult ε Bool) = pure x ∧
        (JsNum.lt b a : JsResult ε Bool) = pure (!x)) ∨
      ((JsNum.lt a b : JsResult ε Bool) = failModel .nonIntegral ∧
        (JsNum.lt b a : JsResult ε Bool) = failModel .nonIntegral) := by
  have order : ∀ i j : Int, i ≠ j → decide (j < i) = !decide (i < j) := by
    intro i j ne
    by_cases h : i < j
    · simp [h, Int.not_lt.2 (Int.le_of_lt h)]
    · have : j < i := by omega
      simp [h, this]
  cases a <;> cases b <;> first | exact absurd rfl ha | exact absurd rfl hb | exact absurd rfl hab | skip
  all_goals first
    | (right; exact ⟨rfl, rfl⟩)
    | (left; exact ⟨_, rfl, rfl⟩)
    | skip
  all_goals left
  · rename_i i j
    exact ⟨_, rfl, congrArg pure (order i j fun h => hab (by simp [JsNum.strictEq, h]))⟩
  · rename_i i
    exact ⟨_, rfl, congrArg pure (order i 0 fun h => hab (by simp [JsNum.strictEq, h]))⟩
  · rename_i j
    exact ⟨_, rfl, congrArg pure (order 0 j fun h => hab (by simp [JsNum.strictEq, h]))⟩

/-! ## `compareShapes` -/

/-- Proof-side Boolean: `s` is a strict prefix of `l`. -/
def sp (s l : List JsString) : Bool := decide (s.length < l.length) && s.isPrefixOf l

private theorem swap_A : swapContainment (JsString.ofUtf16 "ALessB") = JsString.ofUtf16 "BLessA" := by decide
private theorem swap_B : swapContainment (JsString.ofUtf16 "BLessA") = JsString.ofUtf16 "ALessB" := by decide
private theorem swap_E : swapContainment (JsString.ofUtf16 "Equal") = JsString.ofUtf16 "Equal" := by decide
private theorem swap_I : swapContainment (JsString.ofUtf16 "Incomparable") = JsString.ofUtf16 "Incomparable" := by decide

private theorem cAB : JsString.ofUtf16 "ALessB" ≠ JsString.ofUtf16 "BLessA" := by decide
private theorem cAE : JsString.ofUtf16 "ALessB" ≠ JsString.ofUtf16 "Equal" := by decide
private theorem cAI : JsString.ofUtf16 "ALessB" ≠ JsString.ofUtf16 "Incomparable" := by decide
private theorem cBE : JsString.ofUtf16 "BLessA" ≠ JsString.ofUtf16 "Equal" := by decide
private theorem cBI : JsString.ofUtf16 "BLessA" ≠ JsString.ofUtf16 "Incomparable" := by decide
private theorem cEI : JsString.ofUtf16 "Equal" ≠ JsString.ofUtf16 "Incomparable" := by decide

/-- `strictEq r +Infinity` never faults: it is `r = +Infinity`. -/
theorem strictEq_posInf (r : JsNum) :
    (JsNum.strictEq r JsNum.posInf : JsResult ε Bool) = pure (decide (r = .posInf)) := by
  cases r <;> simp [JsNum.strictEq]

/-- The unfolding of `compareShapes` with the two externals interpreted. -/
theorem compareShapes_unfold (a b : Record_SpecShape) :
    compareShapes (ε := ε) a b =
      if a.path = b.path then
        (JsNum.strictEq a.reach b.reach >>= fun e =>
          if e then pure (JsString.ofUtf16 "Equal")
          else JsNum.lt a.reach b.reach >>= fun l =>
            pure (if l then JsString.ofUtf16 "ALessB" else JsString.ofUtf16 "BLessA"))
      else if sp a.path b.path then
        pure (if a.reach = .posInf then JsString.ofUtf16 "BLessA" else JsString.ofUtf16 "Incomparable")
      else if sp b.path a.path then
        pure (if b.reach = .posInf then JsString.ofUtf16 "ALessB" else JsString.ofUtf16 "Incomparable")
      else pure (JsString.ofUtf16 "Incomparable") := by
  unfold compareShapes
  simp only [samePath_eq, isStrictPrefix_eq, strictEq_posInf, pure_bind]
  by_cases h1 : a.path = b.path
  · simp [h1]
  · simp only [h1, decide_false, Bool.false_eq_true, ite_false, sp]
    by_cases h2 : (decide (a.path.length < b.path.length) && a.path.isPrefixOf b.path) = true
    · simp [h2]
    · by_cases h3 : (decide (b.path.length < a.path.length) && b.path.isPrefixOf a.path) = true
      · simp [h2, h3]
      · simp [h2, h3]

theorem sp_not_both (p q : List JsString) (h : sp p q = true) : sp q p = false := by
  unfold sp at h ⊢
  simp only [Bool.and_eq_true, decide_eq_true_eq] at h
  simp [Nat.not_lt.2 (Nat.le_of_lt h.1)]

/-- Legacy `compareShapes_refl`, restated: a shape is `"Equal"` to itself
exactly when its `reach` is a comparable number (`F1`: NaN and `frac` are
excluded, see `compareShapes_nan_reach_refl` / `compareShapes_frac_reach_refl`). -/
theorem compareShapes_refl (a : Record_SpecShape)
    (h1 : a.reach ≠ .nan) (h2 : ∀ v, a.reach ≠ .frac v) :
    compareShapes (ε := ε) a a = pure (JsString.ofUtf16 "Equal") := by
  rw [compareShapes_unfold]
  have : (JsNum.strictEq a.reach a.reach : JsResult ε Bool) = pure true := by
    cases hr : a.reach <;> simp_all [JsNum.strictEq]
  simp [this]

/-- Satisfiability witness for the `compareShapes_refl` premise: `reach = 1`
(what `shapeOf` produces for a `*` spec). -/
theorem compareShapes_refl_witness (p : List JsString) :
    compareShapes (ε := ε) ({ path := p, reach := JsNum.int 1 } : Record_SpecShape)
      { path := p, reach := JsNum.int 1 } = pure (JsString.ofUtf16 "Equal") :=
  compareShapes_refl _ (by simp) (by simp)

/-- `F1`: with `reach = NaN` a shape is NOT `"Equal"` to itself: `NaN !== NaN`
and `NaN < NaN` is `false`, so the last row answers `"BLessA"`. -/
theorem compareShapes_nan_reach_refl (p : List JsString) :
    compareShapes (ε := ε) ({ path := p, reach := JsNum.nan } : Record_SpecShape)
      { path := p, reach := JsNum.nan } = pure (JsString.ofUtf16 "BLessA") := by
  rw [compareShapes_unfold]
  simp [JsNum.strictEq, JsNum.lt]

/-- `F1`: with an erased-`frac` reach the comparison fails the model
(`frac === frac` cannot be decided). -/
theorem compareShapes_frac_reach_refl (p : List JsString) :
    compareShapes (ε := ε) ({ path := p, reach := (JsNum.frac .oneHalf) } : Record_SpecShape)
      { path := p, reach := (JsNum.frac .oneHalf) } = failModel .nonIntegral := by
  rw [compareShapes_unfold]
  simp [JsNum.strictEq]
  rfl

/-- INV-PILOT-005 — `compareShapes` is well-defined regardless of argument
order: swapping the operands swaps `"ALessB"`/`"BLessA"` and leaves
`"Equal"`/`"Incomparable"` fixed, for every pair of shapes whose `reach` is not
NaN (`F2`; `frac` is allowed: both orders then fault or order consistently
against an infinity).  The equality is between results, faults included. -/
theorem compareShapes_symm (a b : Record_SpecShape)
    (ha : a.reach ≠ .nan) (hb : b.reach ≠ .nan) :
    compareShapes (ε := ε) b a = (compareShapes (ε := ε) a b >>= fun c => pure (swapContainment c)) := by
  rw [compareShapes_unfold b a, compareShapes_unfold a b]
  by_cases h : a.path = b.path
  · have h' : b.path = a.path := h.symm
    simp only [eq_true h, eq_true h', ite_true]
    generalize a.reach = r1 at *
    generalize b.reach = r2 at *
    have sides : ∀ i j : Int, i ≠ j → (i < j ∧ ¬ j < i ∧ ¬ j = i) ∨ (¬ i < j ∧ j < i ∧ ¬ j = i) := by omega
    cases r1 <;> cases r2 <;> first | (exfalso; simp_all; done) | skip
    all_goals first
      | (rename_i i j
         by_cases e : i = j
         · subst e; simp [JsNum.strictEq, JsNum.lt, swap_E]
         · by_cases l : i < j
           · have l' : ¬ j < i := by omega
             have e' : ¬ j = i := fun x => e x.symm
             simp [JsNum.strictEq, JsNum.lt, swap_A, e, e', l, l']
           · have l' : j < i := by omega
             have e' : ¬ j = i := fun x => e x.symm
             simp [JsNum.strictEq, JsNum.lt, swap_B, e, e', l, l'])
      | (simp [JsNum.strictEq, JsNum.lt, swap_A, swap_B, swap_E]; done)
      | rfl
      | (simp only [JsNum.strictEq, JsNum.lt]
         rename_i i
         by_cases e : i = 0
         · subst e; simp [swap_E]
         · rcases sides i 0 e with ⟨l, l', e'⟩ | ⟨l, l', e'⟩ <;> simp [swap_A, swap_B, e, l, l'])
  · have h' : ¬ b.path = a.path := fun e => h e.symm
    simp only [eq_false h, eq_false h', ite_false]
    by_cases h1 : sp a.path b.path = true
    · have h2 := sp_not_both _ _ h1
      simp only [h1, h2]
      by_cases hr : a.reach = .posInf <;> simp [hr, swap_B, swap_I]
    · by_cases h3 : sp b.path a.path = true
      · have h4 := sp_not_both _ _ h3
        simp only [h3, h4]
        by_cases hr : b.reach = .posInf <;> simp [hr, swap_A, swap_I]
      · simp [h1, h3, swap_I]

/-! ## The constructor half -/

theorem shapeOf_reach (spec : JsString) (s : Record_SpecShape)
    (h : shapeOf (ε := ε) spec = pure s) : s.reach = .int 1 ∨ s.reach = .posInf := by
  simp only [shapeOf, Spec.bind_eq_pure_iff] at h
  obtain ⟨segs, -, k, -, h⟩ := h
  split at h
  · simp only [Spec.bind_eq_pure_iff] at h
    obtain ⟨_, -, _, -, h⟩ := h
    have := Spec.pure_inj.1 h
    subst this; simp
  · split at h
    · simp only [Spec.bind_eq_pure_iff] at h
      obtain ⟨_, -, _, -, h⟩ := h
      have := Spec.pure_inj.1 h
      subst this; simp
    · have := Spec.pure_inj.1 h
      subst this; simp

/-- `xs.slice(0, -1)` drops the last element. -/
theorem slice_dropLast {ε α : Type} (xs : List α) :
    (TsLean.Array.slice xs (JsNum.int 0) (JsNum.int (-1)) : JsResult ε (List α))
      = pure xs.dropLast := by
  simp only [TsLean.Array.slice, TsLean.Array.clampedBound, pure_bind]
  congr 1
  rw [List.dropLast_eq_take]
  have hmin : min (0 : Int) (xs.length : Int) = 0 := by omega
  have e : (max (max ((xs.length : Int) + -1) 0 - 0) 0).toNat = xs.length - 1 := by omega
  simp only [hmin, show ((-1 : Int) < 0) = True from by decide,
    show ((0 : Int) < 0) = False from by decide, ite_true, ite_false, Int.toNat_zero,
    List.drop_zero, e]

/-- `xs[xs.length - 1]` of a non-empty split reads the last segment. -/
theorem getIndex_last (init : List JsString) (t : JsString) :
    TsLean.Array.getIndex (init ++ [t]) (JsNum.int ((init ++ [t]).length - 1 : Int))
      = some t := by
  have h1 : ((init ++ [t]).length : Int) - 1 = (init.length : Int) := by simp
  have h0 : (0 : Int) ≤ (init.length : Int) := Int.natCast_nonneg _
  have h3 : (init.length : Int) < (init.length : Int) + 1 := by omega
  rw [h1]
  simp [TsLean.Array.getIndex, TsLean.Array.canonicalIndex?, h0, h3]

/-- Common prefix of the three `shapeOf` rows: for a split `init ++ [t]` whose
length is a safe integer, `shapeOf` reaches the terminal `t` and dispatches on
it (`segments.slice(0, -1)` is the facade's `TsLean.Array.slice`). -/
theorem shapeOf_of_split (spec t : JsString) (init : List JsString)
    (hp : (parseFieldPath spec : JsResult ε (List JsString)) = pure (init ++ [t]))
    (hn : ((init ++ [t]).length : Int) ≤ JsNum.MAX_SAFE) :
    shapeOf (ε := ε) spec =
      (if t = JsString.ofUtf16 "*" then pure { path := init, reach := JsNum.int 1 }
       else if t = JsString.ofUtf16 "**" then pure { path := init, reach := JsNum.posInf }
       else pure { path := init ++ [t], reach := JsNum.posInf }) := by
  have hsub : (JsNum.sub (TsLean.Array.length (init ++ [t])) (JsNum.int 1)
      : JsResult ε JsNum) = pure (JsNum.int ((init ++ [t]).length - 1 : Int)) := by
    have := JsNum.sub_int_safe (ε := ε) (i := ((init ++ [t]).length : Int)) (j := 1)
      (by simp only [JsNum.safeInt, JsNum.MAX_SAFE] at hn ⊢; omega) (by simp [JsNum.safeInt, JsNum.MAX_SAFE])
      (by simp only [JsNum.safeInt, JsNum.MAX_SAFE] at hn ⊢; omega)
    exact this
  have hneg : (JsNum.neg (.int 1) : JsResult ε JsNum) = pure (.int (-1)) := rfl
  unfold shapeOf
  rw [hp, pure_bind]
  simp only [hsub, getIndex_last, pure_bind, some_beq_dec]
  by_cases h1 : t = JsString.ofUtf16 "*"
  · subst h1
    simp only [decide_true, ite_true, hneg, pure_bind, slice_dropLast,
      List.dropLast_concat]
  · by_cases h2 : t = JsString.ofUtf16 "**"
    · subst h2
      have h1' : ¬ (JsString.ofUtf16 "**" = JsString.ofUtf16 "*") := by decide
      simp only [h1', decide_false, Bool.false_eq_true, ite_false, decide_true, ite_true,
        hneg, pure_bind, slice_dropLast, List.dropLast_concat]
    · simp only [h1, h2, decide_false, Bool.false_eq_true, ite_false]

/-- `compareFieldPaths` is `compareShapes` of the two `shapeOf`s. -/
theorem compareFieldPaths_of_shapes (specA specB : JsString) (sa sb : Record_SpecShape)
    (ha : shapeOf (ε := ε) specA = pure sa) (hb : shapeOf (ε := ε) specB = pure sb) :
    compareFieldPaths (ε := ε) specA specB = compareShapes (ε := ε) sa sb := by
  unfold compareFieldPaths
  rw [ha, hb]
  simp

/-- INV-PILOT-005 at the spec-string level: for any two specs that `shapeOf`
accepts, swapping the specs swaps `"ALessB"`/`"BLessA"`.  No premise on `reach`
is needed: `shapeOf` only produces `1` or `+Infinity` (`shapeOf_reach`), so the
NaN counterexample of `compareShapes_nan_symm_fails` is unreachable from
strings. -/
theorem compareFieldPaths_symm (specA specB : JsString) (sa sb : Record_SpecShape)
    (ha : shapeOf (ε := ε) specA = pure sa) (hb : shapeOf (ε := ε) specB = pure sb) :
    compareFieldPaths (ε := ε) specB specA
      = (compareFieldPaths (ε := ε) specA specB >>= fun c => pure (swapContainment c)) := by
  rw [compareFieldPaths_of_shapes specB specA sb sa hb ha,
    compareFieldPaths_of_shapes specA specB sa sb ha hb]
  have hna : sa.reach ≠ .nan := by rcases shapeOf_reach _ _ ha with h | h <;> rw [h] <;> simp
  have hnb : sb.reach ≠ .nan := by rcases shapeOf_reach _ _ hb with h | h <;> rw [h] <;> simp
  exact compareShapes_symm sa sb hna hnb

/-- `F2` witness: with a NaN `reach` and equal paths BOTH orders answer
`"BLessA"`, so `compareShapes b a = swap (compareShapes a b)` is false. -/
theorem compareShapes_nan_symm_fails (p : List JsString) :
    compareShapes (ε := ε) ({ path := p, reach := JsNum.nan } : Record_SpecShape)
        { path := p, reach := JsNum.int 1 } = pure (JsString.ofUtf16 "BLessA")
    ∧ compareShapes (ε := ε) ({ path := p, reach := JsNum.int 1 } : Record_SpecShape)
        { path := p, reach := JsNum.nan } = pure (JsString.ofUtf16 "BLessA")
    ∧ ¬ (compareShapes (ε := ε) ({ path := p, reach := JsNum.int 1 } : Record_SpecShape)
          { path := p, reach := JsNum.nan }
        = (compareShapes (ε := ε) ({ path := p, reach := JsNum.nan } : Record_SpecShape)
            { path := p, reach := JsNum.int 1 } >>= fun c => pure (swapContainment c))) := by
  have h1 : compareShapes (ε := ε) ({ path := p, reach := JsNum.nan } : Record_SpecShape)
        { path := p, reach := JsNum.int 1 } = pure (JsString.ofUtf16 "BLessA") := by
    rw [compareShapes_unfold]; simp [JsNum.strictEq, JsNum.lt]
  have h2 : compareShapes (ε := ε) ({ path := p, reach := JsNum.int 1 } : Record_SpecShape)
        { path := p, reach := JsNum.nan } = pure (JsString.ofUtf16 "BLessA") := by
    rw [compareShapes_unfold]; simp [JsNum.strictEq, JsNum.lt]
  refine ⟨h1, h2, ?_⟩
  rw [h1, h2, pure_bind, swap_B]
  intro h
  exact cAB.symm (Spec.pure_inj.1 h)

/-- Paths that are neither equal nor prefix-related are `"Incomparable"`,
whatever the reach (NaN and `frac` included): the conservative default. -/
theorem compareShapes_disjoint (a b : Record_SpecShape)
    (h1 : a.path ≠ b.path) (h2 : sp a.path b.path = false) (h3 : sp b.path a.path = false) :
    compareShapes (ε := ε) a b = pure (JsString.ofUtf16 "Incomparable") := by
  rw [compareShapes_unfold]
  simp [h1, h2, h3]

/-- A strict prefix path answers by its own reach only: `"BLessA"` exactly
when it reaches `+Infinity`, else `"Incomparable"` (any reach value). -/
theorem compareShapes_prefix (a b : Record_SpecShape)
    (h1 : a.path ≠ b.path) (h2 : sp a.path b.path = true) :
    compareShapes (ε := ε) a b = pure (if a.reach = .posInf then JsString.ofUtf16 "BLessA"
      else JsString.ofUtf16 "Incomparable") := by
  rw [compareShapes_unfold]
  simp [h1, h2]

/-- Equal paths and integer reaches order numerically. -/
theorem compareShapes_same_path_int (p : List JsString) (i j : Int) :
    compareShapes (ε := ε) ({ path := p, reach := JsNum.int i } : Record_SpecShape)
        { path := p, reach := JsNum.int j }
      = pure (if i = j then JsString.ofUtf16 "Equal"
          else if i < j then JsString.ofUtf16 "ALessB" else JsString.ofUtf16 "BLessA") := by
  rw [compareShapes_unfold]
  by_cases e : i = j
  · subst e; simp [JsNum.strictEq]
  · simp [JsNum.strictEq, JsNum.lt, e]

/-! ## Concrete spec strings -/

theorem parse_a_dstar :
    (parseFieldPath (JsString.ofUtf16 "a.**") : JsResult ε (List JsString))
      = pure [JsString.ofUtf16 "a", JsString.ofUtf16 "**"] := by rfl

theorem parse_a_star :
    (parseFieldPath (JsString.ofUtf16 "a.*") : JsResult ε (List JsString))
      = pure [JsString.ofUtf16 "a", JsString.ofUtf16 "*"] := by rfl

theorem parse_a_b :
    (parseFieldPath (JsString.ofUtf16 "a.b") : JsResult ε (List JsString))
      = pure [JsString.ofUtf16 "a", JsString.ofUtf16 "b"] := by rfl

private theorem ne_dstar_star : ¬ (JsString.ofUtf16 "**" = JsString.ofUtf16 "*") := by decide
private theorem ne_b_star : ¬ (JsString.ofUtf16 "b" = JsString.ofUtf16 "*") := by decide
private theorem ne_b_dstar : ¬ (JsString.ofUtf16 "b" = JsString.ofUtf16 "**") := by decide

theorem shapeOf_a_dstar :
    shapeOf (ε := ε) (JsString.ofUtf16 "a.**")
      = pure ({ path := [JsString.ofUtf16 "a"], reach := JsNum.posInf } : Record_SpecShape) := by
  rw [shapeOf_of_split _ (JsString.ofUtf16 "**") [JsString.ofUtf16 "a"] parse_a_dstar
    (by simp [JsNum.MAX_SAFE])]
  simp [ne_dstar_star]

theorem shapeOf_a_star :
    shapeOf (ε := ε) (JsString.ofUtf16 "a.*")
      = pure ({ path := [JsString.ofUtf16 "a"], reach := JsNum.int 1 } : Record_SpecShape) := by
  rw [shapeOf_of_split _ (JsString.ofUtf16 "*") [JsString.ofUtf16 "a"] parse_a_star
    (by simp [JsNum.MAX_SAFE])]
  simp

theorem shapeOf_a_b :
    shapeOf (ε := ε) (JsString.ofUtf16 "a.b")
      = pure ({ path := [JsString.ofUtf16 "a", JsString.ofUtf16 "b"], reach := JsNum.posInf }
          : Record_SpecShape) := by
  rw [shapeOf_of_split _ (JsString.ofUtf16 "b") [JsString.ofUtf16 "a"] parse_a_b
    (by simp [JsNum.MAX_SAFE])]
  simp [ne_b_star, ne_b_dstar]

/-- `a.**` is strictly broader than `a.b`: the answer is `"BLessA"`. -/
theorem compareFieldPaths_dstar_vs_leaf :
    compareFieldPaths (ε := ε) (JsString.ofUtf16 "a.**") (JsString.ofUtf16 "a.b")
      = pure (JsString.ofUtf16 "BLessA") := by
  rw [compareFieldPaths_of_shapes _ _ _ _ (shapeOf_a_dstar) (shapeOf_a_b),
    compareShapes_prefix _ _ (by simp) (by decide)]
  simp

/-- `a.*` (one level) against `a.b` is `"Incomparable"`: the conservative
answer the source's doc comment requires. -/
theorem compareFieldPaths_star_vs_leaf :
    compareFieldPaths (ε := ε) (JsString.ofUtf16 "a.*") (JsString.ofUtf16 "a.b")
      = pure (JsString.ofUtf16 "Incomparable") := by
  rw [compareFieldPaths_of_shapes _ _ _ _ (shapeOf_a_star) (shapeOf_a_b),
    compareShapes_prefix _ _ (by simp) (by decide)]
  simp

end TsLeanProofs.FieldPathShape
