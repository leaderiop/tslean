import TsLean
import TsLeanCorpus.External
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
  whose callback takes the INDEX.  The front-end lowers a callback method with
  an index argument outside a directly recursive function to an opaque external
  (`TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_every_6b4deab0`);
  `shapeOf` likewise calls `ext_es_ReadonlyArray_prototype_slice_06b01382`.
  These are the ONLY externals of the module (the manifest lists no refused
  declaration for it).  Every theorem that reaches them takes a NAMED premise:
  `ExtEvery` (the external is JS `Array.prototype.every` with index, ECMA-262
  §23.1.3.5) or `ExtSlice` (the external is the model's `TsLean.Array.slice`).
  Both are satisfiable: `extEvery_satisfiable`/`extSlice_satisfiable` exhibit a
  function of the external's type meeting them (the reference implementations
  `everyFrom` and `TsLean.Array.slice`).
* All corpus functions here are `JsResult TslValue _`.  The only fault sources
  are the erased `frac` (`JsNum.strictEq`/`lt` on two `frac`s, or `frac` against
  an int) and `shapeOf` on an empty split; nothing throws.
* `reach` is a `JsNum`: NaN and `frac` are representable, so the legacy
  `Option Nat` order (`reachLt`) does not exist here.  No trichotomy or `omega`
  is used on `JsNum`; statements carry `≠ .nan` premises or case on the five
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

/-! ## Reference semantics of the two externals and the named premises -/

/-- Reference `Array.prototype.every` with an index-taking callback
(ECMA-262 §23.1.3.5): elements in order from position `k`, the index passed as
the number `k`, stopping at the first `false`, propagating callback faults. -/
def everyFrom {ε α : Type} (p : α → JsNum → JsResult ε Bool) : Nat → List α → JsResult ε Bool
  | _, [] => pure true
  | k, x :: xs => do
    let ok ← p x (JsNum.int (k : Int))
    if ok then everyFrom p (k + 1) xs else pure false

/-- Premise `ExtEvery`: the opaque external is JS `every` with an index. -/
def ExtEvery : Prop :=
  ∀ (xs : List JsString) (p : JsString → JsNum → JsResult TslValue Bool),
    TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_every_6b4deab0 xs p = everyFrom p 0 xs

/-- Premise `ExtSlice`: the opaque external is the model's `slice`. -/
def ExtSlice : Prop :=
  ∀ (xs : List JsString) (b e : JsNum),
    TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_slice_06b01382 xs b e
      = (TsLean.Array.slice xs b e : JsResult TslValue (List JsString))

/-- `ExtEvery` is satisfiable: a function of the external's type meets it. -/
theorem extEvery_satisfiable :
    ∃ f : List JsString → (JsString → JsNum → JsResult TslValue Bool) → JsResult TslValue Bool,
      ∀ xs p, f xs p = everyFrom p 0 xs :=
  ⟨fun xs p => everyFrom p 0 xs, fun _ _ => rfl⟩

/-- `ExtSlice` is satisfiable. -/
theorem extSlice_satisfiable :
    ∃ f : List JsString → JsNum → JsNum → JsResult TslValue (List JsString),
      ∀ xs b e, f xs b e = TsLean.Array.slice xs b e :=
  ⟨fun xs b e => TsLean.Array.slice xs b e, fun _ _ _ => rfl⟩

/-- Sanity check of the reference: for a pure callback `everyFrom` is
`List.all` over the elements paired with their indices from `k`. -/
theorem everyFrom_pure {α : Type} (q : α → JsNum → Bool) (xs : List α) :
    ∀ k, (everyFrom (fun x i => (pure (q x i) : JsResult TslValue Bool)) k xs)
      = pure (xs.zipIdx k |>.all (fun (x, j) => q x (JsNum.int (j : Int)))) := by
  induction xs with
  | nil => intro k; rfl
  | cons x xs ih =>
    intro k
    simp only [everyFrom, pure_bind, List.zipIdx_cons, List.all_cons]
    cases q x (JsNum.int (k : Int)) <;> simp [ih]

/-! ## Closed forms of `samePath` / `isStrictPrefix` -/

/-- The emitted callback of `samePath`/`isStrictPrefix` at element `x`, index
`i`, against the other path `q`. -/
private abbrev cb (q : List JsString) : JsString → JsNum → JsResult TslValue Bool :=
  fun (segment : JsString) (i : JsNum) => do
    let idx ← TsLean.Array.atIndex q i
    let idx_some ← idx.getDM (TsLean.failModel TsLean.ModelError.unsupported)
    pure (segment == idx_some)

theorem beq_dec (a b : JsString) : (a == b) = decide (a = b) := by
  by_cases h : a = b <;> simp [h]

/-- The index walk compares `xs` against `q` from position `k`: it is the
Boolean prefix test, provided the walk stays inside `q`. -/
theorem everyFrom_cb {q : List JsString} :
    ∀ (xs : List JsString) (k : Nat), k + xs.length ≤ q.length →
      everyFrom (cb q) k xs = pure (xs.isPrefixOf (q.drop k)) := by
  intro xs
  induction xs with
  | nil => intro k _; rfl
  | cons x xs ih =>
    intro k hk
    simp only [List.length_cons] at hk
    have hlt : k < q.length := by omega
    have hd : q.drop k = q[k] :: q.drop (k + 1) := List.drop_eq_getElem_cons hlt
    have hat : (TsLean.Array.atIndex q (JsNum.int (k : Int)) : JsResult TslValue (Option JsString))
        = pure (some q[k]) := by
      have hk0 : (0 : Int) ≤ (k : Int) := Int.natCast_nonneg _
      have hkl : (k : Int) < (q.length : Int) := by exact_mod_cast hlt
      simp [TsLean.Array.atIndex, Int.not_lt.2 hk0, hk0, hkl]
    have hcb : cb q x (JsNum.int (k : Int)) = pure (x == q[k]) := by
      simp [cb, hat, Option.getDM]
    simp only [everyFrom, hcb, pure_bind, hd, List.isPrefixOf_cons_cons]
    by_cases hx : (x == q[k]) = true
    · simp only [hx, ite_true, Bool.true_and]
      exact ih (k + 1) (by omega)
    · have : (x == q[k]) = false := by simpa using hx
      simp [this]

/-- Closed form: `samePath p q` never faults, throws or diverges and is list
equality. -/
theorem samePath_eq (hE : ExtEvery) (p q : List JsString) :
    samePath p q = pure (decide (p = q)) := by
  unfold samePath
  have hl : (JsNum.strictEq (TsLean.Array.length p) (TsLean.Array.length q) :
      JsResult TslValue Bool) = pure (decide (p.length = q.length)) := by
    simp [TsLean.Array.length, JsNum.strictEq, Int.natCast_inj]
  rw [hl, pure_bind]
  by_cases hlen : p.length = q.length
  · simp only [hlen, decide_true, ite_true]
    show (do let r ← _; pure r : JsResult TslValue Bool) = _
    rw [hE]
    simp only [bind_pure]
    have := everyFrom_cb (q := q) p 0 (by omega)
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
theorem isStrictPrefix_eq (hE : ExtEvery) (s l : List JsString) :
    isStrictPrefix s l = pure (decide (s.length < l.length) && s.isPrefixOf l) := by
  unfold isStrictPrefix
  have hl : (JsNum.lt (TsLean.Array.length s) (TsLean.Array.length l) :
      JsResult TslValue Bool) = pure (decide (s.length < l.length)) := by
    simp [TsLean.Array.length, JsNum.lt]
  rw [hl, pure_bind]
  by_cases hlen : s.length < l.length
  · simp only [hlen, decide_true, ite_true, Bool.true_and]
    show (do let r ← _; pure r : JsResult TslValue Bool) = _
    rw [hE]
    simp only [bind_pure]
    rw [everyFrom_cb (q := l) s 0 (by omega)]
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
theorem samePath_symm (hE : ExtEvery) (p q : List JsString) : samePath p q = samePath q p := by
  rw [samePath_eq hE, samePath_eq hE]
  congr 2
  exact propext ⟨Eq.symm, Eq.symm⟩

/-- Legacy `isStrictPrefix_not_both`: two paths cannot each be a strict prefix
of the other.  The premise is the ok-`true` outcome, the conclusion the
ok-`false` outcome. -/
theorem isStrictPrefix_not_both (hE : ExtEvery) (p q : List JsString)
    (h : isStrictPrefix p q = pure true) : isStrictPrefix q p = pure false := by
  rw [isStrictPrefix_eq hE] at h ⊢
  have h' := Spec.pure_inj.1 h
  have hlt : p.length < q.length := by
    have := h'; simp only [Bool.and_eq_true, decide_eq_true_eq] at this; exact this.1
  simp [Nat.not_lt.2 (Nat.le_of_lt hlt)]

/-! ## The `JsNum` order on `reach` -/

/-- Legacy `reachLt_asymm`, over the emitted `JsNum.lt`: for two non-NaN
operands that are not the same value, exactly one of `a < b`, `b < a` holds,
or (erased `frac` operands) both directions fault.  `frac`/`frac` of two
different erased values also faults both ways; equal constructors other than
`frac` are excluded by `a ≠ b`. -/
theorem lt_asymm_of_ne (a b : JsNum) (ha : a ≠ .nan) (hb : b ≠ .nan) (hab : a ≠ b) :
    (∃ x, (JsNum.lt a b : JsResult TslValue Bool) = pure x ∧
        (JsNum.lt b a : JsResult TslValue Bool) = pure (!x)) ∨
      ((JsNum.lt a b : JsResult TslValue Bool) = failModel .nonIntegral ∧
        (JsNum.lt b a : JsResult TslValue Bool) = failModel .nonIntegral) := by
  cases a <;> cases b <;> first | (exfalso; simp_all; done) | skip
  all_goals first
    | (right; exact ⟨rfl, rfl⟩)
    | (left; exact ⟨_, rfl, rfl⟩)
    | skip
  rename_i i j
  left
  refine ⟨decide (i < j), rfl, ?_⟩
  show (pure (decide (j < i)) : JsResult TslValue Bool) = pure (!decide (i < j))
  congr 1
  have : i ≠ j := fun h => hab (by rw [h])
  by_cases h : i < j
  · simp [h, Int.not_lt.2 (Int.le_of_lt h)]
  · have : j < i := by omega
    simp [h, this]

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
    (JsNum.strictEq r JsNum.posInf : JsResult TslValue Bool) = pure (decide (r = .posInf)) := by
  cases r <;> simp [JsNum.strictEq]

/-- The unfolding of `compareShapes` with the two externals interpreted. -/
theorem compareShapes_unfold (hE : ExtEvery) (a b : Record_SpecShape) :
    compareShapes a b =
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
  simp only [samePath_eq hE, isStrictPrefix_eq hE, strictEq_posInf, pure_bind]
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
theorem compareShapes_refl (hE : ExtEvery) (a : Record_SpecShape)
    (h1 : a.reach ≠ .nan) (h2 : a.reach ≠ .frac) :
    compareShapes a a = pure (JsString.ofUtf16 "Equal") := by
  rw [compareShapes_unfold hE]
  have : (JsNum.strictEq a.reach a.reach : JsResult TslValue Bool) = pure true := by
    cases hr : a.reach <;> simp_all [JsNum.strictEq]
  simp [this]

/-- Satisfiability witness for the `compareShapes_refl` premise: `reach = 1`
(what `shapeOf` produces for a `*` spec). -/
theorem compareShapes_refl_witness (hE : ExtEvery) (p : List JsString) :
    compareShapes ({ path := p, reach := JsNum.int 1 } : Record_SpecShape)
      { path := p, reach := JsNum.int 1 } = pure (JsString.ofUtf16 "Equal") :=
  compareShapes_refl hE _ (by simp) (by simp)

/-- `F1`: with `reach = NaN` a shape is NOT `"Equal"` to itself: `NaN !== NaN`
and `NaN < NaN` is `false`, so the last row answers `"BLessA"`. -/
theorem compareShapes_nan_reach_refl (hE : ExtEvery) (p : List JsString) :
    compareShapes ({ path := p, reach := JsNum.nan } : Record_SpecShape)
      { path := p, reach := JsNum.nan } = pure (JsString.ofUtf16 "BLessA") := by
  rw [compareShapes_unfold hE]
  simp [JsNum.strictEq, JsNum.lt]

/-- `F1`: with an erased-`frac` reach the comparison fails the model
(`frac === frac` cannot be decided). -/
theorem compareShapes_frac_reach_refl (hE : ExtEvery) (p : List JsString) :
    compareShapes ({ path := p, reach := JsNum.frac } : Record_SpecShape)
      { path := p, reach := JsNum.frac } = failModel .nonIntegral := by
  rw [compareShapes_unfold hE]
  simp [JsNum.strictEq]
  rfl

/-- INV-PILOT-005 — `compareShapes` is well-defined regardless of argument
order: swapping the operands swaps `"ALessB"`/`"BLessA"` and leaves
`"Equal"`/`"Incomparable"` fixed, for every pair of shapes whose `reach` is not
NaN (`F2`; `frac` is allowed: both orders then fault or order consistently
against an infinity).  The equality is between results, faults included. -/
theorem compareShapes_symm (hE : ExtEvery) (a b : Record_SpecShape)
    (ha : a.reach ≠ .nan) (hb : b.reach ≠ .nan) :
    compareShapes b a = (compareShapes a b >>= fun c => pure (swapContainment c)) := by
  rw [compareShapes_unfold hE b a, compareShapes_unfold hE a b]
  by_cases h : a.path = b.path
  · have h' : b.path = a.path := h.symm
    simp only [eq_true h, eq_true h', ite_true]
    generalize a.reach = r1 at *
    generalize b.reach = r2 at *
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
      | (simp [JsNum.strictEq, JsNum.lt, swap_A, swap_B, swap_E]; try rfl)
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
    (h : shapeOf spec = pure s) : s.reach = .int 1 ∨ s.reach = .posInf := by
  simp only [shapeOf, Spec.bind_eq_pure_iff] at h
  obtain ⟨segs, -, k, -, o, -, t, -, h⟩ := h
  split at h
  · simp only [Spec.bind_eq_pure_iff] at h
    obtain ⟨_, -, _, -, h⟩ := h
    have := Spec.pure_inj.1 h
    subst this; simp
  · simp only [Spec.bind_eq_pure_iff] at h
    obtain ⟨_, -, h⟩ := h
    split at h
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
theorem atIndex_last {ε : Type} (init : List JsString) (t : JsString) :
    (TsLean.Array.atIndex (init ++ [t]) (JsNum.int ((init ++ [t]).length - 1 : Int))
      : JsResult ε (Option JsString)) = pure (some t) := by
  have h1 : ((init ++ [t]).length : Int) - 1 = (init.length : Int) := by simp
  have h0 : (0 : Int) ≤ (init.length : Int) := Int.natCast_nonneg _
  have h3 : (init.length : Int) < (init.length : Int) + 1 := by omega
  rw [h1]
  simp [TsLean.Array.atIndex, Int.not_lt.2 h0, h0, h3]

/-- Common prefix of the three `shapeOf` rows: for a split `init ++ [t]` whose
length is a safe integer, `shapeOf` reaches the terminal `t` and dispatches on
it (`ExtSlice` interprets `segments.slice(0, -1)`). -/
theorem shapeOf_of_split (hS : ExtSlice) (spec t : JsString) (init : List JsString)
    (hp : (parseFieldPath spec : JsResult TslValue (List JsString)) = pure (init ++ [t]))
    (hn : ((init ++ [t]).length : Int) ≤ JsNum.MAX_SAFE) :
    shapeOf spec =
      (if t = JsString.ofUtf16 "*" then pure { path := init, reach := JsNum.int 1 }
       else if t = JsString.ofUtf16 "**" then pure { path := init, reach := JsNum.posInf }
       else pure { path := init ++ [t], reach := JsNum.posInf }) := by
  have hsub : (JsNum.sub (TsLean.Array.length (init ++ [t])) (JsNum.int 1)
      : JsResult TslValue JsNum) = pure (JsNum.int ((init ++ [t]).length - 1 : Int)) := by
    have := JsNum.sub_int_safe (ε := TslValue) (i := ((init ++ [t]).length : Int)) (j := 1)
      (by simp only [JsNum.safeInt, JsNum.MAX_SAFE] at hn ⊢; omega) (by simp [JsNum.safeInt, JsNum.MAX_SAFE])
      (by simp only [JsNum.safeInt, JsNum.MAX_SAFE] at hn ⊢; omega)
    exact this
  unfold shapeOf
  rw [hp, pure_bind]
  simp only [hsub, atIndex_last, pure_bind, Option.getDM_some, beq_dec]
  have hS' := hS
  unfold ExtSlice at hS'
  by_cases h1 : t = JsString.ofUtf16 "*"
  · subst h1
    simp only [decide_true, ite_true, JsNum.neg_int, pure_bind, hS', slice_dropLast,
      List.dropLast_concat]
  · by_cases h2 : t = JsString.ofUtf16 "**"
    · subst h2
      have h1' : ¬ (JsString.ofUtf16 "**" = JsString.ofUtf16 "*") := by decide
      simp only [h1', decide_false, Bool.false_eq_true, ite_false, decide_true, ite_true,
        JsNum.neg_int, pure_bind, hS', slice_dropLast, List.dropLast_concat]
    · simp only [h1, h2, decide_false, Bool.false_eq_true, ite_false]

/-- `compareFieldPaths` is `compareShapes` of the two `shapeOf`s. -/
theorem compareFieldPaths_of_shapes (specA specB : JsString) (sa sb : Record_SpecShape)
    (ha : shapeOf specA = pure sa) (hb : shapeOf specB = pure sb) :
    compareFieldPaths specA specB = compareShapes sa sb := by
  unfold compareFieldPaths
  rw [ha, hb]
  simp

/-- INV-PILOT-005 at the spec-string level: for any two specs that `shapeOf`
accepts, swapping the specs swaps `"ALessB"`/`"BLessA"`.  No premise on `reach`
is needed: `shapeOf` only produces `1` or `+Infinity` (`shapeOf_reach`), so the
NaN counterexample of `compareShapes_nan_symm_fails` is unreachable from
strings. -/
theorem compareFieldPaths_symm (hE : ExtEvery) (specA specB : JsString) (sa sb : Record_SpecShape)
    (ha : shapeOf specA = pure sa) (hb : shapeOf specB = pure sb) :
    compareFieldPaths specB specA
      = (compareFieldPaths specA specB >>= fun c => pure (swapContainment c)) := by
  rw [compareFieldPaths_of_shapes specB specA sb sa hb ha,
    compareFieldPaths_of_shapes specA specB sa sb ha hb]
  have hna : sa.reach ≠ .nan := by rcases shapeOf_reach _ _ ha with h | h <;> rw [h] <;> simp
  have hnb : sb.reach ≠ .nan := by rcases shapeOf_reach _ _ hb with h | h <;> rw [h] <;> simp
  exact compareShapes_symm hE sa sb hna hnb

/-- `F2` witness: with a NaN `reach` and equal paths BOTH orders answer
`"BLessA"`, so `compareShapes b a = swap (compareShapes a b)` is false. -/
theorem compareShapes_nan_symm_fails (hE : ExtEvery) (p : List JsString) :
    compareShapes ({ path := p, reach := JsNum.nan } : Record_SpecShape)
        { path := p, reach := JsNum.int 1 } = pure (JsString.ofUtf16 "BLessA")
    ∧ compareShapes ({ path := p, reach := JsNum.int 1 } : Record_SpecShape)
        { path := p, reach := JsNum.nan } = pure (JsString.ofUtf16 "BLessA")
    ∧ ¬ (compareShapes ({ path := p, reach := JsNum.int 1 } : Record_SpecShape)
          { path := p, reach := JsNum.nan }
        = (compareShapes ({ path := p, reach := JsNum.nan } : Record_SpecShape)
            { path := p, reach := JsNum.int 1 } >>= fun c => pure (swapContainment c))) := by
  have h1 : compareShapes ({ path := p, reach := JsNum.nan } : Record_SpecShape)
        { path := p, reach := JsNum.int 1 } = pure (JsString.ofUtf16 "BLessA") := by
    rw [compareShapes_unfold hE]; simp [JsNum.strictEq, JsNum.lt]
  have h2 : compareShapes ({ path := p, reach := JsNum.int 1 } : Record_SpecShape)
        { path := p, reach := JsNum.nan } = pure (JsString.ofUtf16 "BLessA") := by
    rw [compareShapes_unfold hE]; simp [JsNum.strictEq, JsNum.lt]
  refine ⟨h1, h2, ?_⟩
  rw [h1, h2, pure_bind, swap_B]
  intro h
  exact cAB.symm (Spec.pure_inj.1 h)

/-- Paths that are neither equal nor prefix-related are `"Incomparable"`,
whatever the reach (NaN and `frac` included): the conservative default. -/
theorem compareShapes_disjoint (hE : ExtEvery) (a b : Record_SpecShape)
    (h1 : a.path ≠ b.path) (h2 : sp a.path b.path = false) (h3 : sp b.path a.path = false) :
    compareShapes a b = pure (JsString.ofUtf16 "Incomparable") := by
  rw [compareShapes_unfold hE]
  simp [h1, h2, h3]

/-- A strict prefix path answers by its own reach only: `"BLessA"` exactly
when it reaches `+Infinity`, else `"Incomparable"` (any reach value). -/
theorem compareShapes_prefix (hE : ExtEvery) (a b : Record_SpecShape)
    (h1 : a.path ≠ b.path) (h2 : sp a.path b.path = true) :
    compareShapes a b = pure (if a.reach = .posInf then JsString.ofUtf16 "BLessA"
      else JsString.ofUtf16 "Incomparable") := by
  rw [compareShapes_unfold hE]
  simp [h1, h2]

/-- Equal paths and integer reaches order numerically. -/
theorem compareShapes_same_path_int (hE : ExtEvery) (p : List JsString) (i j : Int) :
    compareShapes ({ path := p, reach := JsNum.int i } : Record_SpecShape)
        { path := p, reach := JsNum.int j }
      = pure (if i = j then JsString.ofUtf16 "Equal"
          else if i < j then JsString.ofUtf16 "ALessB" else JsString.ofUtf16 "BLessA") := by
  rw [compareShapes_unfold hE]
  by_cases e : i = j
  · subst e; simp [JsNum.strictEq]
  · simp [JsNum.strictEq, JsNum.lt, e]

/-! ## Concrete spec strings (ext premises interpreted) -/

theorem parse_a_dstar :
    (parseFieldPath (JsString.ofUtf16 "a.**") : JsResult TslValue (List JsString))
      = pure [JsString.ofUtf16 "a", JsString.ofUtf16 "**"] := by rfl

theorem parse_a_star :
    (parseFieldPath (JsString.ofUtf16 "a.*") : JsResult TslValue (List JsString))
      = pure [JsString.ofUtf16 "a", JsString.ofUtf16 "*"] := by rfl

theorem parse_a_b :
    (parseFieldPath (JsString.ofUtf16 "a.b") : JsResult TslValue (List JsString))
      = pure [JsString.ofUtf16 "a", JsString.ofUtf16 "b"] := by rfl

private theorem ne_dstar_star : ¬ (JsString.ofUtf16 "**" = JsString.ofUtf16 "*") := by decide
private theorem ne_b_star : ¬ (JsString.ofUtf16 "b" = JsString.ofUtf16 "*") := by decide
private theorem ne_b_dstar : ¬ (JsString.ofUtf16 "b" = JsString.ofUtf16 "**") := by decide

theorem shapeOf_a_dstar (hS : ExtSlice) :
    shapeOf (JsString.ofUtf16 "a.**")
      = pure ({ path := [JsString.ofUtf16 "a"], reach := JsNum.posInf } : Record_SpecShape) := by
  rw [shapeOf_of_split hS _ (JsString.ofUtf16 "**") [JsString.ofUtf16 "a"] parse_a_dstar
    (by simp [JsNum.MAX_SAFE])]
  simp [ne_dstar_star]

theorem shapeOf_a_star (hS : ExtSlice) :
    shapeOf (JsString.ofUtf16 "a.*")
      = pure ({ path := [JsString.ofUtf16 "a"], reach := JsNum.int 1 } : Record_SpecShape) := by
  rw [shapeOf_of_split hS _ (JsString.ofUtf16 "*") [JsString.ofUtf16 "a"] parse_a_star
    (by simp [JsNum.MAX_SAFE])]
  simp

theorem shapeOf_a_b (hS : ExtSlice) :
    shapeOf (JsString.ofUtf16 "a.b")
      = pure ({ path := [JsString.ofUtf16 "a", JsString.ofUtf16 "b"], reach := JsNum.posInf }
          : Record_SpecShape) := by
  rw [shapeOf_of_split hS _ (JsString.ofUtf16 "b") [JsString.ofUtf16 "a"] parse_a_b
    (by simp [JsNum.MAX_SAFE])]
  simp [ne_b_star, ne_b_dstar]

/-- `a.**` is strictly broader than `a.b`: the answer is `"BLessA"`. -/
theorem compareFieldPaths_dstar_vs_leaf (hE : ExtEvery) (hS : ExtSlice) :
    compareFieldPaths (JsString.ofUtf16 "a.**") (JsString.ofUtf16 "a.b")
      = pure (JsString.ofUtf16 "BLessA") := by
  rw [compareFieldPaths_of_shapes _ _ _ _ (shapeOf_a_dstar hS) (shapeOf_a_b hS),
    compareShapes_prefix hE _ _ (by simp) (by decide)]
  simp

/-- `a.*` (one level) against `a.b` is `"Incomparable"`: the conservative
answer the source's doc comment requires. -/
theorem compareFieldPaths_star_vs_leaf (hE : ExtEvery) (hS : ExtSlice) :
    compareFieldPaths (JsString.ofUtf16 "a.*") (JsString.ofUtf16 "a.b")
      = pure (JsString.ofUtf16 "Incomparable") := by
  rw [compareFieldPaths_of_shapes _ _ _ _ (shapeOf_a_star hS) (shapeOf_a_b hS),
    compareShapes_prefix hE _ _ (by simp) (by decide)]
  simp

end TsLeanProofs.FieldPathShape
