import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.PolicyTrees

/-!
# ChainSafety — proofs over the GENERATED corpus (T-P2-19)

Statements over the emitted `TsLeanCorpus.Apps.PolicyTrees.{Record_PChain, evalChain}`
(`fixtures/apps/policy-trees.ts`, INV-QD-018).  `evalChain` is a `partial_fixpoint`
function over `JsResult`; it exposes an unfolding equation only, and every
proof rewrites with it (`rw [evalChain]`), never `decide`/`rfl` on a recursive call.

## How the legacy statements are restated

* **JS comparisons, not `Nat` order.**  Bounds and fields are `JsNum`.  The
  emitted leaf tests are `JsNum.le b field`, `JsNum.lt field b`,
  `JsNum.strictEq field b` (all `JsResult`: NaN makes `<`, `<=`, `===` false,
  `frac` against an int fails `nonIntegral`).  A premise "`b ≤ f`" therefore
  becomes the named hypothesis `JsNum.le b f = pure true` ("the JS `b <= f`
  evaluates, without fault, to true"); "`f < b`" becomes
  `JsNum.lt f b = pure true`; "`¬ (f < b)`" becomes `JsNum.lt f b = pure false`
  (evaluates to false, NOT merely "not true": a `frac` fault is excluded).
  Each hypothesis is satisfiable: see `hypotheses_satisfiable`.
* **`chain_two_agrees_nested_or`** used `omega` trichotomy, false for NaN
  (`¬ (0 <= NaN)` does not give `NaN < 0`).  It is restated as
  `= pure (x1 || x2)` where `x1`, `x2` are the values of the JS `<=` leaves
  (`chain_two_agrees_nested_or`); `nan_breaks_trichotomy` is the witness for
  why the legacy proof cannot be ported literally, and `two_gte_nan_denies`
  is the NaN instance.
* **Tags through field values.**  `PChain.op` is a `JsString` (any string, the
  shape is coarse).  The statements are about `op = "Gte"` etc. as field values,
  and `chain_unknown_op_defers` states what happens for every other string
  (divergence D3: the legacy file only covered the four ops).
* **Totality (divergence D1 analogue).**  Unlike `RolePermissions`,
  `evalChain` is NOT total on all Lean values: a `frac` bound/field makes a
  comparison fault.  Termination on finite chains is not the issue
  (a cyclic chain is not a Lean value).  `evalChain_total_ints` proves that
  it returns a boolean whenever the field and every bound are integers.

No external is called: **no external hypothesis**.  The recursion through
`t.getDM failModel` is narrowing (`some` after the `isNone` test); the proofs
show that fault branch never fires.
-/

namespace TsLeanProofs.ChainSafety

open TsLean TsLeanCorpus.Apps.PolicyTrees

/-! ## String facts for the four ops -/

section
local macro "ne_str" : tactic => `(tactic| decide)
@[local simp] private theorem s_gl : (JsString.ofUtf16 "Gte" = JsString.ofUtf16 "Lt") = False := by
  apply eq_false; ne_str
@[local simp] private theorem s_ge : (JsString.ofUtf16 "Gte" = JsString.ofUtf16 "Eq") = False := by
  apply eq_false; ne_str
@[local simp] private theorem s_gn : (JsString.ofUtf16 "Gte" = JsString.ofUtf16 "Neq") = False := by
  apply eq_false; ne_str
@[local simp] private theorem s_lg : (JsString.ofUtf16 "Lt" = JsString.ofUtf16 "Gte") = False := by
  apply eq_false; ne_str
@[local simp] private theorem s_le : (JsString.ofUtf16 "Lt" = JsString.ofUtf16 "Eq") = False := by
  apply eq_false; ne_str
@[local simp] private theorem s_ln : (JsString.ofUtf16 "Lt" = JsString.ofUtf16 "Neq") = False := by
  apply eq_false; ne_str
@[local simp] private theorem s_eg : (JsString.ofUtf16 "Eq" = JsString.ofUtf16 "Gte") = False := by
  apply eq_false; ne_str
@[local simp] private theorem s_el : (JsString.ofUtf16 "Eq" = JsString.ofUtf16 "Lt") = False := by
  apply eq_false; ne_str
@[local simp] private theorem s_en : (JsString.ofUtf16 "Eq" = JsString.ofUtf16 "Neq") = False := by
  apply eq_false; ne_str
@[local simp] private theorem s_ng : (JsString.ofUtf16 "Neq" = JsString.ofUtf16 "Gte") = False := by
  apply eq_false; ne_str
@[local simp] private theorem s_nl : (JsString.ofUtf16 "Neq" = JsString.ofUtf16 "Lt") = False := by
  apply eq_false; ne_str
@[local simp] private theorem s_ne : (JsString.ofUtf16 "Neq" = JsString.ofUtf16 "Eq") = False := by
  apply eq_false; ne_str

/-! ## Legacy theorems -/

/-- Legacy `chain_denies_exhausted`: an exhausted chain denies, for EVERY field
(NaN and `frac` included: the `none` test precedes any comparison). -/
theorem chain_denies_exhausted {ε : Type} (f : JsNum) :
    evalChain (ε := ε) none f = pure false := by
  rw [evalChain]; simp

/-- Legacy `chain_gte_grants`: a Gte leaf whose JS `b <= f` is true grants,
whatever the tail. -/
theorem chain_gte_grants {ε : Type} (b f : JsNum) (t : Option Record_PChain)
    (h : JsNum.le (ε := ε) b f = pure true) :
    evalChain (ε := ε) (some { bound := b, left := t, op := JsString.ofUtf16 "Gte" }) f = pure true := by
  rw [evalChain]; simp [h]

/-- Legacy `chain_gte_unsatisfied_defers`, sharpest premise: the JS `b <= f`
is false (which covers `f < b` AND the NaN cases).  The node defers to its tail. -/
theorem chain_gte_defers_of_le_false {ε : Type} (b f : JsNum) (t : Option Record_PChain)
    (h : JsNum.le (ε := ε) b f = pure false) :
    evalChain (ε := ε) (some { bound := b, left := t, op := JsString.ofUtf16 "Gte" }) f = evalChain t f := by
  conv => lhs; rw [evalChain]
  simp [h]

/-- JS `f < b` true implies JS `b <= f` false (no NaN, no fault in either). -/
theorem le_false_of_lt {ε : Type} (b f : JsNum) (h : JsNum.lt (ε := ε) f b = pure true) :
    JsNum.le (ε := ε) b f = pure false := by
  have h' := congrArg run h
  cases f <;> cases b <;> simp [JsNum.lt, failModel, run] at h' <;> simp [JsNum.le] <;> (congr 1; simp; omega)

/-- Legacy `chain_gte_unsatisfied_defers` with the legacy premise `f < b`
(JS `<`). -/
theorem chain_gte_unsatisfied_defers {ε : Type} (b f : JsNum) (t : Option Record_PChain)
    (h : JsNum.lt (ε := ε) f b = pure true) :
    evalChain (ε := ε) (some { bound := b, left := t, op := JsString.ofUtf16 "Gte" }) f = evalChain t f :=
  chain_gte_defers_of_le_false b f t (le_false_of_lt b f h)

/-- Legacy `chain_lt_unsatisfied_defers`: an Lt leaf whose JS `f < b` is false
defers to the tail (the chain equals its tail). -/
theorem chain_lt_unsatisfied_defers {ε : Type} (b f : JsNum) (t : Option Record_PChain)
    (h : JsNum.lt (ε := ε) f b = pure false) :
    evalChain (ε := ε) (some { bound := b, left := t, op := JsString.ofUtf16 "Lt" }) f = evalChain t f := by
  conv => lhs; rw [evalChain]
  simp [h]

/-- Companion of the above (not a legacy theorem): a satisfied Lt leaf grants. -/
theorem chain_lt_grants {ε : Type} (b f : JsNum) (t : Option Record_PChain)
    (h : JsNum.lt (ε := ε) f b = pure true) :
    evalChain (ε := ε) (some { bound := b, left := t, op := JsString.ofUtf16 "Lt" }) f = pure true := by
  rw [evalChain]; simp [h]

/-- Eq leaf grants iff the JS `===` is true; Neq iff it is false.  The NaN
consequences (`NaN === x` false, so `Neq` grants) follow from `JsNum.strictEq`. -/
theorem chain_eq_grants {ε : Type} (b f : JsNum) (t : Option Record_PChain)
    (h : JsNum.strictEq (ε := ε) f b = pure true) :
    evalChain (ε := ε) (some { bound := b, left := t, op := JsString.ofUtf16 "Eq" }) f = pure true := by
  rw [evalChain]; simp [h]

theorem chain_eq_defers {ε : Type} (b f : JsNum) (t : Option Record_PChain)
    (h : JsNum.strictEq (ε := ε) f b = pure false) :
    evalChain (ε := ε) (some { bound := b, left := t, op := JsString.ofUtf16 "Eq" }) f = evalChain t f := by
  conv => lhs; rw [evalChain]
  simp [h]

theorem chain_neq_grants {ε : Type} (b f : JsNum) (t : Option Record_PChain)
    (h : JsNum.strictEq (ε := ε) f b = pure false) :
    evalChain (ε := ε) (some { bound := b, left := t, op := JsString.ofUtf16 "Neq" }) f = pure true := by
  rw [evalChain]; simp [h]

theorem chain_neq_defers {ε : Type} (b f : JsNum) (t : Option Record_PChain)
    (h : JsNum.strictEq (ε := ε) f b = pure true) :
    evalChain (ε := ε) (some { bound := b, left := t, op := JsString.ofUtf16 "Neq" }) f = evalChain t f := by
  conv => lhs; rw [evalChain]
  simp [h]

/-- Divergence D3: an op string other than the four tested ones always defers
to the tail (the shape allows any string). -/
theorem chain_unknown_op_defers {ε : Type} (op : JsString) (b f : JsNum)
    (t : Option Record_PChain)
    (h1 : op ≠ JsString.ofUtf16 "Gte") (h2 : op ≠ JsString.ofUtf16 "Lt")
    (h3 : op ≠ JsString.ofUtf16 "Eq") (h4 : op ≠ JsString.ofUtf16 "Neq") :
    evalChain (ε := ε) (some { bound := b, left := t, op := op }) f = evalChain t f := by
  conv => lhs; rw [evalChain]
  simp [h1, h2, h3, h4]

/-- Legacy `chain_two_agrees_nested_or`, restated with the JS comparison
values: the two-link Gte chain evaluates to the disjunction of the two JS
`<=` leaves.  `x1`, `x2` are the (fault-free) values of `b1 <= f`, `b2 <= f`. -/
theorem chain_two_agrees_nested_or {ε : Type} (b1 b2 f : JsNum) (x1 x2 : Bool)
    (h1 : JsNum.le (ε := ε) b1 f = pure x1) (h2 : JsNum.le (ε := ε) b2 f = pure x2) :
    evalChain (ε := ε)
        (some { bound := b1, left := some { bound := b2, left := none, op := JsString.ofUtf16 "Gte" }, op := JsString.ofUtf16 "Gte" }) f
      = pure (x1 || x2) := by
  cases x1
  · rw [chain_gte_defers_of_le_false b1 f _ h1]
    cases x2
    · rw [chain_gte_defers_of_le_false b2 f _ h2, chain_denies_exhausted]; rfl
    · rw [chain_gte_grants b2 f _ h2]; rfl
  · rw [chain_gte_grants b1 f _ h1]; rfl

/-- Short-circuit form: once the first leaf is true the second comparison is
never evaluated, so its value (even a fault) is irrelevant. -/
theorem chain_two_short_circuit {ε : Type} (b1 b2 f : JsNum)
    (h1 : JsNum.le (ε := ε) b1 f = pure true) :
    evalChain (ε := ε)
        (some { bound := b1, left := some { bound := b2, left := none, op := JsString.ofUtf16 "Gte" }, op := JsString.ofUtf16 "Gte" }) f
      = pure true :=
  chain_gte_grants b1 f _ h1

/-- Why the legacy `omega` proof does not port: with a NaN field, `¬ (b <= f)`
holds but `f < b` does not (both JS comparisons are false). -/
theorem nan_breaks_trichotomy {ε : Type} (b : JsNum) :
    JsNum.le (ε := ε) b .nan = pure false ∧ JsNum.lt (ε := ε) .nan b = pure false := by
  cases b <;> simp [JsNum.le, JsNum.lt]

/-- NaN instance of the two-link agreement: a NaN field never satisfies a Gte
leaf, so the chain denies, whatever the bounds. -/
theorem two_gte_nan_denies {ε : Type} (b1 b2 : JsNum) :
    evalChain (ε := ε)
        (some { bound := b1, left := some { bound := b2, left := none, op := JsString.ofUtf16 "Gte" }, op := JsString.ofUtf16 "Gte" }) .nan
      = pure false := by
  have h1 := (nan_breaks_trichotomy (ε := ε) b1).1
  have h2 := (nan_breaks_trichotomy (ε := ε) b2).1
  rw [chain_two_agrees_nested_or b1 b2 .nan false false h1 h2]; rfl

/-- Legacy `chain_two_denies`: the two-link Lt chain with both JS `f < b`
false denies. -/
theorem chain_two_denies {ε : Type} (b1 b2 f : JsNum)
    (h1 : JsNum.lt (ε := ε) f b1 = pure false) (h2 : JsNum.lt (ε := ε) f b2 = pure false) :
    evalChain (ε := ε)
        (some { bound := b1, left := some { bound := b2, left := none, op := JsString.ofUtf16 "Lt" }, op := JsString.ofUtf16 "Lt" }) f
      = pure false := by
  rw [chain_lt_unsatisfied_defers b1 f _ h1, chain_lt_unsatisfied_defers b2 f _ h2,
    chain_denies_exhausted]

/-- NaN instance of `chain_two_denies`: the premises hold for every bound when
the field is NaN, so a NaN field is denied by the Lt chain. -/
theorem two_lt_nan_denies {ε : Type} (b1 b2 : JsNum) :
    evalChain (ε := ε)
        (some { bound := b1, left := some { bound := b2, left := none, op := JsString.ofUtf16 "Lt" }, op := JsString.ofUtf16 "Lt" }) .nan
      = pure false :=
  chain_two_denies b1 b2 .nan (by cases b1 <;> simp [JsNum.lt]) (by cases b2 <;> simp [JsNum.lt])

/-- NaN and Eq/Neq: `NaN === x` is false, so Eq defers and Neq grants (the
legacy `Nat` model has no such case). -/
theorem neq_nan_grants {ε : Type} (b : JsNum) (t : Option Record_PChain) :
    evalChain (ε := ε) (some { bound := b, left := t, op := JsString.ofUtf16 "Neq" }) .nan = pure true :=
  chain_neq_grants b .nan t (by cases b <;> simp [JsNum.strictEq])

theorem eq_nan_defers {ε : Type} (b : JsNum) (t : Option Record_PChain) :
    evalChain (ε := ε) (some { bound := b, left := t, op := JsString.ofUtf16 "Eq" }) .nan = evalChain t .nan :=
  chain_eq_defers b .nan t (by cases b <;> simp [JsNum.strictEq])

/-- The hypotheses used above are satisfiable (scratch-check kept as a theorem):
concrete values for each of the JS-comparison premises. -/
theorem hypotheses_satisfiable {ε : Type} :
    JsNum.le (ε := ε) (.int 1) (.int 2) = pure true ∧
    JsNum.le (ε := ε) (.int 3) (.int 2) = pure false ∧
    JsNum.lt (ε := ε) (.int 2) (.int 3) = pure true ∧
    JsNum.lt (ε := ε) (.int 3) (.int 2) = pure false ∧
    JsNum.strictEq (ε := ε) (.int 2) (.int 2) = pure true ∧
    JsNum.strictEq (ε := ε) (.int 2) (.int 3) = pure false := by
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_⟩ <;> simp [JsNum.le, JsNum.lt, JsNum.strictEq]

/-! ## Totality on comparable inputs -/

/-- Every bound of the chain is an integer. -/
inductive IntChain : Option Record_PChain → Prop
  | none : IntChain none
  | some (op : JsString) (i : Int) (l : Option Record_PChain) :
      IntChain l → IntChain (some { bound := .int i, left := l, op := op })

/-- With an integer field and integer bounds every comparison is fault-free, so
the walk returns a boolean.  (On finite chains; cyclic chains are not Lean values.) -/
theorem evalChain_total_ints {ε : Type} (j : Int) :
    ∀ t, IntChain t → ∃ b : Bool, evalChain (ε := ε) t (.int j) = pure b := by
  intro t ht
  induction ht with
  | none => exact ⟨false, chain_denies_exhausted _⟩
  | some op i l _ ih =>
    obtain ⟨b, hb⟩ := ih
    by_cases hg : op = JsString.ofUtf16 "Gte"
    · subst hg
      by_cases hle : i ≤ j
      · exact ⟨true, chain_gte_grants _ _ _ (by simp [JsNum.le, hle])⟩
      · exact ⟨b, by rw [chain_gte_defers_of_le_false _ _ _ (by simp [JsNum.le, hle]), hb]⟩
    by_cases hl : op = JsString.ofUtf16 "Lt"
    · subst hl
      by_cases hlt : j < i
      · exact ⟨true, chain_lt_grants _ _ _ (by simp [JsNum.lt, hlt])⟩
      · exact ⟨b, by rw [chain_lt_unsatisfied_defers _ _ _ (by simp [JsNum.lt, hlt]), hb]⟩
    by_cases he : op = JsString.ofUtf16 "Eq"
    · subst he
      by_cases hij : j = i
      · exact ⟨true, chain_eq_grants _ _ _ (by simp [JsNum.strictEq, hij])⟩
      · exact ⟨b, by rw [chain_eq_defers _ _ _ (by simp [JsNum.strictEq, hij]), hb]⟩
    by_cases hn : op = JsString.ofUtf16 "Neq"
    · subst hn
      by_cases hij : j = i
      · exact ⟨b, by rw [chain_neq_defers _ _ _ (by simp [JsNum.strictEq, hij]), hb]⟩
      · exact ⟨true, chain_neq_grants _ _ _ (by simp [JsNum.strictEq, hij])⟩
    exact ⟨b, by rw [chain_unknown_op_defers op _ _ _ hg hl he hn, hb]⟩

end

end TsLeanProofs.ChainSafety
