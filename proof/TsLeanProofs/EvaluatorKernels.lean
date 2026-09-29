import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.EvaluatorKernels

/-!
# EvaluatorKernels — proofs over the GENERATED corpus (T-P2-11b)

Theorems about the emitted `TsLeanCorpus.Apps.EvaluatorKernels.{allOf, anyOf,
hasActedPolicy, hasNotActedPolicy, notHasActedNaive, historyUnknown,
ERROR_CODES}` (INV-QD-014, INV-QD-005, INV-QD-010).

## Assumptions (named, never silent)

`allOf`/`anyOf` call `Array.prototype.find` (opaque external
`ext_es_ReadonlyArray_prototype_find_f8f2d354`, at `boolean`).  Their theorems
use it ONLY through `FindBoolSpec` (first element whose callback returns true;
callback faults propagate).  The history-port kernels and the error-code table
need no assumption.

The `answer` of `hasActedPolicy` is a `JsString` (the three-valued enum
collapses to `JsString`); statements quantify over arbitrary strings.
-/

namespace TsLeanProofs.EvaluatorKernels

open TsLean TsLeanCorpus.Apps.EvaluatorKernels

/-- Reference semantics of `Array.prototype.find` over `JsResult`. -/
def findM {ε α : Type} : List α → (α → JsResult ε Bool) → JsResult ε (Option α)
  | [], _ => pure none
  | x :: xs, p => do
      let b ← p x
      if b then pure (some x) else findM xs p

/-- ASSUMPTION: `find` at `boolean` agrees with `findM`. -/
def FindBoolSpec : Prop :=
  ∀ (xs : List Bool) (p : Bool → JsResult TslValue Bool),
    TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_f8f2d354 xs p = findM xs p

theorem findM_pure {ε α : Type} (xs : List α) (f : α → Bool) :
    findM (ε := ε) xs (fun x => pure (f x)) = pure (xs.find? f) := by
  induction xs with
  | nil => simp [findM]
  | cons x xs ih =>
    simp only [findM, pure_bind, List.find?_cons]
    cases f x <;> simp [ih]

/-- `allOf` is the conjunction of the whole list (closed form, every list). -/
theorem allOf_eq (hF : FindBoolSpec) (applies : List Bool) :
    allOf applies = pure (applies.all id) := by
  have hF' : ∀ (xs : List Bool) (p : Bool → JsResult TslValue Bool),
      TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_f8f2d354 xs p = findM xs p := hF
  unfold allOf
  simp only [hF']
  have := findM_pure (ε := TslValue) applies (fun a => a == false)
  simp only [this, pure_bind]
  have hall : applies.all id = decide (false ∉ applies) := by
    rw [Bool.eq_iff_iff]
    simp only [List.all_eq_true, id, decide_eq_true_eq]
    constructor
    · intro h hf; simpa using h false hf
    · intro h a ha; cases a
      · exact absurd ha h
      · rfl
  rw [hall]
  by_cases hm : false ∈ applies <;> simp [hm, Option.isNone_iff_eq_none, List.find?_eq_none]

/-- `anyOf` is the disjunction of the whole list (closed form, every list). -/
theorem anyOf_eq (hF : FindBoolSpec) (applies : List Bool) :
    anyOf applies = pure (applies.any id) := by
  have hF' : ∀ (xs : List Bool) (p : Bool → JsResult TslValue Bool),
      TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_f8f2d354 xs p = findM xs p := hF
  unfold anyOf
  simp only [hF']
  have := findM_pure (ε := TslValue) applies (fun a => a == true)
  simp only [this, pure_bind]
  have hany : applies.any id = decide (true ∈ applies) := by
    rw [Bool.eq_iff_iff]
    simp [List.any_eq_true]
  rw [hany]
  by_cases hm : true ∈ applies <;> simp [hm, Option.isNone_iff_eq_none, List.find?_eq_none]

/-- INV-QD-005: AllOf is blind beyond its first denial — the tail is never
consulted (symbolic tail). -/
theorem allOf_stops_at_first_false (hF : FindBoolSpec) (rest : List Bool) :
    allOf (false :: rest) = pure false := by
  rw [allOf_eq hF]; simp

/-- INV-QD-005: AnyOf is blind beyond its first allow — symbolic tail. -/
theorem anyOf_stops_at_first_true (hF : FindBoolSpec) (rest : List Bool) :
    anyOf (true :: rest) = pure true := by
  rw [anyOf_eq hF]; simp

/-- INV-QD-005, the pure agreement: over fully-known leaves the combinators are
exactly conjunction and disjunction. -/
theorem allOf_anyOf_agree (hF : FindBoolSpec) (x y : Bool) :
    allOf [x, y] = pure (x && y) ∧ anyOf [x, y] = pure (x || y) := by
  rw [allOf_eq hF, anyOf_eq hF]; cases x <;> cases y <;> simp

/-- INV-QD-014: the unwired port denies BOTH polarities — the three-valued
answer satisfies neither policy (any error type). -/
theorem unwired_denies_both_polarities {ε : Type} :
    (hasActedPolicy historyUnknown : JsResult ε _) = pure (JsString.ofUtf16 "Deny")
      ∧ (hasNotActedPolicy historyUnknown : JsResult ε _) = pure (JsString.ofUtf16 "Deny") := by
  have h1 : (historyUnknown == JsString.ofUtf16 "Acted") = false := by decide
  have h2 : (historyUnknown == JsString.ofUtf16 "NotActed") = false := by decide
  simp [hasActedPolicy, hasNotActedPolicy, h1, h2]

/-- INV-QD-014, the boolean-collapse defect: the naive inversion of hasActed
GRANTS under the unwired port while the true hasNotActed denies. -/
theorem naive_inversion_grants_unwired {ε : Type} :
    (notHasActedNaive historyUnknown : JsResult ε _) = pure (JsString.ofUtf16 "Permit")
      ∧ (hasNotActedPolicy historyUnknown : JsResult ε _) = pure (JsString.ofUtf16 "Deny") := by
  have h1 : (historyUnknown == JsString.ofUtf16 "Acted") = false := by decide
  have h2 : (historyUnknown == JsString.ofUtf16 "NotActed") = false := by decide
  have h4 : JsString.ofUtf16 "Deny" ≠ JsString.ofUtf16 "Permit" := by decide
  simp [notHasActedNaive, hasActedPolicy, hasNotActedPolicy, h1, h2, h4]

/-- INV-QD-010: the error-code table is injective — no two tags share a code. -/
theorem error_codes_injective :
    List.Nodup (ERROR_CODES.map (fun e => e.code)) := by
  unfold ERROR_CODES TsLean.List.ofArray
  decide

/-- Every code in the table is an integral, safe number (so the injectivity
above is about actual JS integers, not NaN/frac erasure artefacts). -/
theorem error_codes_safe_ints : ∀ c ∈ ERROR_CODES.map (fun e => e.code), c.isSafeInt := by
  unfold ERROR_CODES TsLean.List.ofArray
  intro c hc
  simp only [List.map_cons, List.map_nil, List.mem_cons, List.not_mem_nil, or_false] at hc
  rcases hc with rfl | rfl | rfl | rfl <;> simp [JsNum.isSafeInt, JsNum.safeInt, JsNum.MAX_SAFE]

end TsLeanProofs.EvaluatorKernels
