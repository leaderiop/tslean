import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.PredicateAgreement

/-!
# PredicateAgreement — proofs over the GENERATED corpus (T-P2-11c)

Theorems about the emitted `TsLeanCorpus.Apps.PredicateAgreement.{compileLeaf,
evalMatcher, runFilter, evalAll2, runAll2, evalAny2, runAny2, evalNegate,
runNegate, explainCompare, explainAll2, explainAny2, explainNegate}`
(INV-QD-018: the predicate and the evaluator admit exactly the same rows;
INV-QD-021: the explanation covers every policy node).

## What is emitted (read first)

* `Record_Compare = Shape_bound_op_1acdda18 {bound : JsNum, op : JsString}` and
  `Record_RowFilter = Shape_op_value_3f08a928 {op : JsString, value : JsNum}`
  are structural shapes.  The comparison operator `op` is a `JsString` FIELD (the
  legacy `CompareOp` enum collapses to `JsString`; the Lean type does not
  restrict it to Eq/Neq/Gte/Lt).  Every statement quantifies over ALL strings;
  none reads the operator from a type.  An operator outside the four falls
  through to the final `<` row in BOTH interpreters, so agreement is universal.
* All functions are non-recursive (no `partial_fixpoint`); the emitted bodies
  unfold definitionally, so most agreement proofs are `rfl`.
* Number comparisons are the JS rows `JsNum.strictEq / ge / lt` and model NaN
  (`false`, never trichotomy) and the erased `frac`
  (`failModel .nonIntegral`); agreement is stated as EQUALITY OF `JsResult`s,
  so it also covers the fault behaviour (the two interpreters fault together).
* `explainCompare` renders `c.bound` with `JsNum.toJsString` (`String(n)`): it
  is total only for bounds that render (safe integers, NaN, infinities).
* No external (`ext_*`) is used by either module: no hypothesis is needed.
  Array literals lower to `TsLean.List.ofArray` and spreads to `++`
  (no callbacks, so the recursive-function facade rule is not involved).

## Divergences from the legacy theorems (details in the T-P2-11c report)

* E1: the legacy explanations were total (`Nat` bound, no error channel:
  INV-QD-021 "totality").  The emitted `explainCompare` FAULTS the model on an
  erased `frac` bound and on an unsafe integer (`explainCompare_frac_faults`,
  `explainCompare_unsafe_faults`).  The node-count / non-emptiness theorems
  carry the premise `Renders bound` (satisfiable: every safe integer, NaN,
  the infinities), and are stated with the exact fragments.
* E2: with a NaN bound the evaluators do NOT behave like the legacy `Nat`
  order: `Eq`, `Gte`, `Lt` deny and `Neq` admits every field
  (`evalMatcher_nan_bound`); `Gte` and `Lt` are not complementary.  Agreement
  (compile is the identity on semantics) is unaffected.
-/

namespace TsLeanProofs.PredicateAgreement

open TsLean TsLeanCorpus.Apps.PredicateAgreement

/-- `pure` is injective on the ok outcome (the carrier is `ExceptT _ Option`, whose
`pure` simp cannot see through). -/
@[simp] theorem pure_inj {ε α : Type} (a b : α) :
    ((pure a : JsResult ε α) = pure b) ↔ a = b := by
  constructor
  · intro h
    have := congrArg TsLean.run h
    simpa using this
  · rintro rfl; rfl

/-- The compiled row filter of a matcher (what `compileLeaf` returns). -/
def compiled (c : Record_Compare) : Record_RowFilter := ⟨c.op, c.bound⟩

/-- `compileLeaf` is total and pure: it never faults, whatever the matcher. -/
theorem compileLeaf_eq {ε : Type} (c : Record_Compare) :
    (compileLeaf c : JsResult ε Record_RowFilter) = pure (compiled c) := rfl

/-- INV-QD-018, the leaf kernel: the compile preserves the matcher on every
field value — the two interpreters are the same comparison, including NaN and
the faulting `frac` rows (an equality of `JsResult`s).  (legacy
`compile_leaf_agrees`, `rfl` there and here.) -/
theorem compile_leaf_agrees {ε : Type} (c : Record_Compare) (field : JsNum) :
    (runFilter (compiled c) field : JsResult ε Bool) = evalMatcher c field := rfl

/-- The same, through the emitted `compileLeaf` (the monadic composition the TS
program performs: compile, then run). -/
theorem compile_leaf_agrees_bind {ε : Type} (c : Record_Compare) (field : JsNum) :
    ((compileLeaf c : JsResult ε Record_RowFilter) >>= fun f => runFilter f field)
      = evalMatcher c field := by
  simp [compileLeaf_eq, compile_leaf_agrees]

/-- INV-QD-018, conjunction: the compiled All2 agrees with the evaluator's All2
(legacy `all2_agrees`). -/
theorem all2_agrees {ε : Type} (p q : Record_Compare) (field : JsNum) :
    (runAll2 (compiled p) (compiled q) field : JsResult ε Bool) = evalAll2 p q field := by
  unfold runAll2 evalAll2
  rw [compile_leaf_agrees, compile_leaf_agrees]

/-- INV-QD-018, disjunction (legacy `any2_agrees`). -/
theorem any2_agrees {ε : Type} (p q : Record_Compare) (field : JsNum) :
    (runAny2 (compiled p) (compiled q) field : JsResult ε Bool) = evalAny2 p q field := by
  unfold runAny2 evalAny2
  rw [compile_leaf_agrees, compile_leaf_agrees]

/-- INV-QD-018, negation (legacy `negate_agrees`). -/
theorem negate_agrees {ε : Type} (p : Record_Compare) (field : JsNum) :
    (runNegate (compiled p) field : JsResult ε Bool) = evalNegate p field := by
  unfold runNegate evalNegate
  rw [compile_leaf_agrees]

/-- All2 agreement through the emitted `compileLeaf`, as the TS program composes it. -/
theorem all2_agrees_bind {ε : Type} (p q : Record_Compare) (field : JsNum) :
    ((compileLeaf p : JsResult ε Record_RowFilter) >>= fun fp =>
      (compileLeaf q : JsResult ε Record_RowFilter) >>= fun fq => runAll2 fp fq field)
      = evalAll2 p q field := by
  simp [compileLeaf_eq, all2_agrees]

/-- Any2 agreement through the emitted `compileLeaf`. -/
theorem any2_agrees_bind {ε : Type} (p q : Record_Compare) (field : JsNum) :
    ((compileLeaf p : JsResult ε Record_RowFilter) >>= fun fp =>
      (compileLeaf q : JsResult ε Record_RowFilter) >>= fun fq => runAny2 fp fq field)
      = evalAny2 p q field := by
  simp [compileLeaf_eq, any2_agrees]

/-- Negate agreement through the emitted `compileLeaf`. -/
theorem negate_agrees_bind {ε : Type} (p : Record_Compare) (field : JsNum) :
    ((compileLeaf p : JsResult ε Record_RowFilter) >>= fun fp => runNegate fp field)
      = evalNegate p field := by
  simp [compileLeaf_eq, negate_agrees]

/-- E2 witness: a NaN bound.  `Eq`, `Gte`, `Lt` deny and `Neq` admits, for EVERY
field value (JS `NaN === x` is `false`, `x >= NaN` and `x < NaN` are `false`).
`Gte` and `Lt` are therefore not complementary here, unlike on the legacy `Nat`. -/
theorem evalMatcher_nan_bound {ε : Type} (field : JsNum) :
    (evalMatcher ⟨.nan, JsString.ofUtf16 "Eq"⟩ field : JsResult ε Bool) = pure false ∧
    (evalMatcher ⟨.nan, JsString.ofUtf16 "Neq"⟩ field : JsResult ε Bool) = pure true ∧
    (evalMatcher ⟨.nan, JsString.ofUtf16 "Gte"⟩ field : JsResult ε Bool) = pure false ∧
    (evalMatcher ⟨.nan, JsString.ofUtf16 "Lt"⟩ field : JsResult ε Bool) = pure false := by
  have h1 : JsString.ofUtf16 "Neq" ≠ JsString.ofUtf16 "Eq" := by decide
  have h2 : JsString.ofUtf16 "Gte" ≠ JsString.ofUtf16 "Eq" := by decide
  have h3 : JsString.ofUtf16 "Gte" ≠ JsString.ofUtf16 "Neq" := by decide
  have h4 : JsString.ofUtf16 "Lt" ≠ JsString.ofUtf16 "Eq" := by decide
  have h5 : JsString.ofUtf16 "Lt" ≠ JsString.ofUtf16 "Neq" := by decide
  have h6 : JsString.ofUtf16 "Lt" ≠ JsString.ofUtf16 "Gte" := by decide
  refine ⟨?_, ?_, ?_, ?_⟩ <;>
    cases field <;>
    simp [evalMatcher, h1, h2, h3, h4, h5, h6, JsNum.strictEq, JsNum.ge, JsNum.le, JsNum.lt]

/-- The four operators are pairwise distinct strings (so the `op`-dispatch above
is a real four-way branch, and the witnesses are not vacuous). -/
theorem ops_distinct :
    JsString.ofUtf16 "Eq" ≠ JsString.ofUtf16 "Neq" ∧ JsString.ofUtf16 "Eq" ≠ JsString.ofUtf16 "Gte" ∧
    JsString.ofUtf16 "Eq" ≠ JsString.ofUtf16 "Lt" ∧ JsString.ofUtf16 "Neq" ≠ JsString.ofUtf16 "Gte" ∧
    JsString.ofUtf16 "Neq" ≠ JsString.ofUtf16 "Lt" ∧ JsString.ofUtf16 "Gte" ≠ JsString.ofUtf16 "Lt" := by
  decide

/-! ## INV-QD-021: the explanation covers every node -/

/-- The bound renders as `String(n)`: `JsNum.toJsString` is ok.  Premise of the
explanation theorems (E1); satisfiable — see `renders_int`, `renders_nan`. -/
def Renders (b : JsNum) : Prop := ∃ s, (JsNum.toJsString b : JsResult TslValue String) = pure s

theorem renders_int (i : Int) (h : JsNum.safeInt i) : Renders (.int i) :=
  ⟨toString i, by simp [JsNum.toJsString, JsNum.toJsStringDigits, h]⟩

theorem renders_isSafeInt (b : JsNum) (h : b.isSafeInt) : Renders b := by
  cases b with
  | int i => exact renders_int i h
  | _ => exact absurd h (by simp [JsNum.isSafeInt])

theorem renders_nan : Renders .nan := ⟨"NaN", rfl⟩
theorem renders_posInf : Renders .posInf := ⟨"Infinity", rfl⟩
theorem renders_negInf : Renders .negInf := ⟨"-Infinity", rfl⟩

/-- The one fragment of a compare node: `"Compare " + op + " " + String(bound)`. -/
def fragment (op : JsString) (s : String) : JsString :=
  JsString.append (JsString.append (JsString.append (JsString.ofUtf16 "Compare ") op)
    (JsString.ofUtf16 " ")) (JsString.ofUtf16 s)

/-- `explainCompare` in closed form: one fragment, exactly when the bound renders. -/
theorem explainCompare_eq {ε : Type} (c : Record_Compare) (s : String)
    (hs : (JsNum.toJsString c.bound : JsResult ε String) = pure s) :
    (explainCompare c : JsResult ε (List JsString)) = pure [fragment c.op s] := by
  unfold explainCompare
  rw [hs]; rfl

/-- E1 witness: the erased-`frac` bound leaves the model. -/
theorem explainCompare_frac_faults {ε : Type} (op : JsString) :
    (explainCompare ⟨.frac, op⟩ : JsResult ε (List JsString)) = failModel .nonIntegral := rfl

/-- E1 witness: an unsafe integer bound (`2^53`) leaves the model (JS would print
the rounded double). -/
theorem explainCompare_unsafe_faults {ε : Type} (op : JsString) :
    (explainCompare ⟨.int 9007199254740992, op⟩ : JsResult ε (List JsString))
      = failModel .unsafeNumber := by
  have h : ¬ JsNum.safeInt 9007199254740992 := by decide
  simp only [explainCompare, JsNum.toJsString, JsNum.toJsStringDigits, h, ite_false]
  rfl

/-- INV-QD-021, the node-count correspondence (legacy `all2_explains_every_node`):
for bounds that render, the All2 explanation is EXACTLY the three fragments
`["AllOf", compare p, compare q]` — one per policy node.  A silently dropped
child would change this list. -/
theorem all2_explains_every_node {p q : Record_Compare} (hp : Renders p.bound)
    (hq : Renders q.bound) :
    ∃ fs : List JsString, (explainAll2 p q : JsResult TslValue (List JsString)) = pure fs ∧
      fs.length = 3 := by
  obtain ⟨sp, hsp⟩ := hp
  obtain ⟨sq, hsq⟩ := hq
  refine ⟨[JsString.ofUtf16 "AllOf", fragment p.op sp, fragment q.op sq], ?_, rfl⟩
  simp [explainAll2, explainCompare_eq p sp hsp, explainCompare_eq q sq hsq]

/-- Same correspondence for Any2 (legacy `any2_explains_every_node`). -/
theorem any2_explains_every_node {p q : Record_Compare} (hp : Renders p.bound)
    (hq : Renders q.bound) :
    ∃ fs : List JsString, (explainAny2 p q : JsResult TslValue (List JsString)) = pure fs ∧
      fs.length = 3 := by
  obtain ⟨sp, hsp⟩ := hp
  obtain ⟨sq, hsq⟩ := hq
  refine ⟨[JsString.ofUtf16 "AnyOf", fragment p.op sp, fragment q.op sq], ?_, rfl⟩
  simp [explainAny2, explainCompare_eq p sp hsp, explainCompare_eq q sq hsq]

/-- Same correspondence for Negate: the Negate node plus its inner (legacy
`negate_explains_every_node`). -/
theorem negate_explains_every_node {p : Record_Compare} (hp : Renders p.bound) :
    ∃ fs : List JsString, (explainNegate p : JsResult TslValue (List JsString)) = pure fs ∧
      fs.length = 2 := by
  obtain ⟨sp, hsp⟩ := hp
  refine ⟨[JsString.ofUtf16 "Negate", fragment p.op sp], ?_, rfl⟩
  simp [explainNegate, explainCompare_eq p sp hsp]

/-- INV-QD-021, non-emptiness (legacy `explanations_nonempty`): for rendering
bounds the explanations exist and are non-empty.  Without the premise they may
FAULT (E1), so "no error channel" is not a theorem of the emitted program. -/
theorem explanations_nonempty {p q : Record_Compare} (hp : Renders p.bound)
    (hq : Renders q.bound) :
    (∃ fs, (explainAll2 p q : JsResult TslValue (List JsString)) = pure fs ∧ fs ≠ []) ∧
    (∃ fs, (explainAny2 p q : JsResult TslValue (List JsString)) = pure fs ∧ fs ≠ []) ∧
    (∃ fs, (explainNegate p : JsResult TslValue (List JsString)) = pure fs ∧ fs ≠ []) := by
  obtain ⟨f1, h1, l1⟩ := all2_explains_every_node hp hq
  obtain ⟨f2, h2, l2⟩ := any2_explains_every_node hp hq
  obtain ⟨f3, h3, l3⟩ := negate_explains_every_node hp
  refine ⟨⟨f1, h1, ?_⟩, ⟨f2, h2, ?_⟩, ⟨f3, h3, ?_⟩⟩ <;> rintro rfl <;> simp_all

/-! ### INV-QD-021, prose safety: the fragments' content -/

/-- A compare fragment is a non-empty string (it starts with `"Compare "`), for
every operator string and rendering. -/
theorem fragment_nonempty (op : JsString) (s : String) : (fragment op s).units.size ≠ 0 := by
  have h8 : (JsString.ofUtf16 "Compare ").units.size ≠ 0 := by decide
  simp only [fragment, JsString.append, Array.size_append]
  omega

theorem bind_eq_pure_iff {ε α β : Type} (m : JsResult ε α) (f : α → JsResult ε β) (b : β) :
    (m >>= f) = pure b ↔ ∃ a, m = pure a ∧ f a = pure b := by
  constructor
  · intro h
    cases m with
    | none => cases h
    | some res =>
      cases res with
      | error e => cases h
      | ok a => exact ⟨a, rfl, h⟩
  · rintro ⟨a, rfl, h⟩
    simpa using h

/-- Legacy `explainCompare_frag_nonempty`: every fragment `explainCompare c` returns
is non-empty, whatever the matcher (the statement is about the emitted function's
ok outcomes: a faulting bound returns no fragment at all, E1). -/
theorem explainCompare_frag_nonempty {ε : Type} (c : Record_Compare) (fs : List JsString)
    (h : (explainCompare c : JsResult ε (List JsString)) = pure fs) :
    ∀ f ∈ fs, f.units.size ≠ 0 := by
  unfold explainCompare at h
  rw [bind_eq_pure_iff] at h
  obtain ⟨s, hs, h⟩ := h
  rw [pure_inj] at h
  subst h
  intro f hf
  simp at hf
  subst hf
  exact fragment_nonempty _ _

/-- Legacy `explainAll2_fragments_nonempty`: every fragment of the All2 explanation is
non-empty, for every (bound-rendering) pair. -/
theorem explainAll2_fragments_nonempty {p q : Record_Compare} (hp : Renders p.bound)
    (hq : Renders q.bound) (fs : List JsString)
    (h : (explainAll2 p q : JsResult TslValue (List JsString)) = pure fs) :
    ∀ f ∈ fs, f.units.size ≠ 0 := by
  obtain ⟨sp, hsp⟩ := hp
  obtain ⟨sq, hsq⟩ := hq
  simp [explainAll2, explainCompare_eq p sp hsp, explainCompare_eq q sq hsq] at h
  subst h
  intro f hf
  simp at hf
  rcases hf with rfl | rfl | rfl
  · decide
  · exact fragment_nonempty _ _
  · exact fragment_nonempty _ _

/-- Legacy `explainAny2_fragments_nonempty`. -/
theorem explainAny2_fragments_nonempty {p q : Record_Compare} (hp : Renders p.bound)
    (hq : Renders q.bound) (fs : List JsString)
    (h : (explainAny2 p q : JsResult TslValue (List JsString)) = pure fs) :
    ∀ f ∈ fs, f.units.size ≠ 0 := by
  obtain ⟨sp, hsp⟩ := hp
  obtain ⟨sq, hsq⟩ := hq
  simp [explainAny2, explainCompare_eq p sp hsp, explainCompare_eq q sq hsq] at h
  subst h
  intro f hf
  simp at hf
  rcases hf with rfl | rfl | rfl
  · decide
  · exact fragment_nonempty _ _
  · exact fragment_nonempty _ _

/-- Legacy `explainNegate_fragments_nonempty` (the legacy statement had an unused
second compare `q`, dropped). -/
theorem explainNegate_fragments_nonempty {p : Record_Compare} (hp : Renders p.bound)
    (fs : List JsString)
    (h : (explainNegate p : JsResult TslValue (List JsString)) = pure fs) :
    ∀ f ∈ fs, f.units.size ≠ 0 := by
  obtain ⟨sp, hsp⟩ := hp
  simp [explainNegate, explainCompare_eq p sp hsp] at h
  subst h
  intro f hf
  simp at hf
  rcases hf with rfl | rfl
  · decide
  · exact fragment_nonempty _ _

/-! ## Satisfiability witnesses -/

/-- The `Renders` premise holds for a concrete matcher, and the explanation is
the expected concrete sentence list for `Negate (Gte 5)`. -/
theorem renders_witness :
    Renders (.int 5) ∧
    (explainNegate ⟨.int 5, JsString.ofUtf16 "Gte"⟩ : JsResult TslValue (List JsString))
      = pure [JsString.ofUtf16 "Negate", fragment (JsString.ofUtf16 "Gte") "5"] := by
  refine ⟨renders_int 5 (by decide), ?_⟩
  have h : (JsNum.toJsString (.int 5) : JsResult TslValue String) = pure "5" := by
    simp [JsNum.toJsString, JsNum.toJsStringDigits, JsNum.safeInt, JsNum.MAX_SAFE]
    rfl
  simp [explainNegate, explainCompare_eq (⟨.int 5, JsString.ofUtf16 "Gte"⟩ : Record_Compare) "5" h]

end TsLeanProofs.PredicateAgreement
