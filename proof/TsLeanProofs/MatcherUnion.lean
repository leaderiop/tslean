import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.MatcherUnion

/-!
# MatcherUnion — the legacy theorems over the GENERATED corpus (T-P5-04e)

Ports `proof/Proof/MatcherUnion.lean` (INV-PILOT-019/021) to `TsLeanCorpus.Apps.MatcherUnion`,
the emission of `fixtures/apps/matcher-union.ts` (qadi's hand-written, self-recursive `Matcher`
union). 18 of its 21 theorems are restated here; the 3 `valueRefKind_*` theorems are obsolete
(the function is refused, `TSL-E203`), with the evidence in
`.plan/reports/P5-proof-port/T-P5-04e.md`.

## What is emitted (read first)

* `Matcher` is a `mutual` block: an `inductive Union_Matcher` with one constructor per tag, each
  holding the variant's record, and the three records that embed a `Matcher`
  (`FieldMatch`, `SomeMatch`, `EveryMatch`) declared in the same block. `ValueRef` is an
  anonymous five-variant union (`LiteralRef` holds the `unknown` carrier `TsLean.Unknown`).
* The builders (`eq`, `exists`, `gte`, `fieldMatch`, …) are emitted functions returning
  `JsResult ε Union_Matcher`, not constructors. A legacy statement about `f (eq ref)` becomes one
  about the bind `do let m ← eq ref; f m`. The `exists` builder is `«exists»` (no `exists_`).
* `matcherDepth` is a `partial_fixpoint` over `JsResult ε JsNum`: Lean exposes its unfolding
  equation (`rw [matcherDepth]`), no computation rule. The `1 + depth` of the source is
  `JsNum.add (JsNum.int 1) d`: exact on safe integers, a model fault past `2^53 - 1`.
* `matcherKind`'s `switch` is a first-match selection (`List.findSomeM?`) over the eight cases
  followed by a `failModel` fall-through.

## Divergences from the legacy theorems

* M1: no `Nat`. `matcherDepth` answers a `JsNum`; the general step theorems
  (`matcherDepth_fieldMatch` and its two siblings) state the emitted JS addition
  `JsNum.add (JsNum.int 1) d` over the inner depth `d`, with no domain assumption, and
  `matcherDepth_step_int` gives the integer result under the explicit premise that `1 + d` is a
  safe integer (the precondition carries the domain).
* M2: `gte` takes a `JsNum` (legacy `Nat`); the field names are `JsString`.
* M3: every builder is a `JsResult`, so each statement is about the bind of the builder and the
  function, for every fault type `ε`. Each is also stated directly over the union constructor,
  which is stronger (every record, not only the builder's).
* M4: `fieldMatchField_eq` of a non-`FieldMatch` is `""`, as legacy; the emitted
  `getDM (failModel …)` of the `FieldMatch` arm is unreachable (`tsAs_FieldMatch` of a
  `FieldMatch` is `some`).
-/

namespace TsLeanProofs.MatcherUnion

open TsLean TsLean.Spec TsLeanCorpus.Apps.MatcherUnion

/-- The `ValueRef` union, under a readable name. -/
abbrev ValueRef :=
  Union_UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRefᵤ002D8de93bb06d19

/-! ## Tag facts -/

private theorem ne_fm_sm : JsString.ofUtf16 "SomeMatch" ≠ JsString.ofUtf16 "FieldMatch" := by
  decide
private theorem ne_fm_em : JsString.ofUtf16 "EveryMatch" ≠ JsString.ofUtf16 "FieldMatch" := by
  decide
private theorem ne_sm_em : JsString.ofUtf16 "EveryMatch" ≠ JsString.ofUtf16 "SomeMatch" := by
  decide

/-! ## The builders -/

theorem eq_def {ε : Type} (ref : ValueRef) :
    eq (ε := ε) ref = pure (.Eq { ref := ref }) := rfl

theorem exists_def {ε : Type} : «exists» (ε := ε) = pure (.Exists { }) := rfl

theorem gte_def {ε : Type} (v : JsNum) : gte (ε := ε) v = pure (.Gte { value := v }) := rfl

theorem fieldMatch_def {ε : Type} (f : JsString) (m : Union_Matcher) :
    fieldMatch (ε := ε) f m = pure (.FieldMatch { field := f, matcher := m }) := rfl

theorem someMatch_def {ε : Type} (m : Union_Matcher) :
    someMatch (ε := ε) m = pure (.SomeMatch { matcher := m }) := rfl

theorem everyMatch_def {ε : Type} (m : Union_Matcher) :
    everyMatch (ε := ε) m = pure (.EveryMatch { matcher := m }) := rfl

/-! ## `isLeafMatcher` -/

/-- Legacy `isLeafMatcher_eq`. -/
theorem isLeafMatcher_eq {ε : Type} (ref : ValueRef) :
    (do let m ← eq (ε := ε) ref; isLeafMatcher m) = pure true := by
  simp +decide [eq, isLeafMatcher, Union_Matcher.tsTag]

/-- Legacy `isLeafMatcher_exists`. -/
theorem isLeafMatcher_exists {ε : Type} :
    (do let m ← «exists» (ε := ε); isLeafMatcher m) = pure true := by
  simp +decide [«exists», isLeafMatcher, Union_Matcher.tsTag]

/-- Legacy `isLeafMatcher_gte` (M2: a `JsNum` bound). -/
theorem isLeafMatcher_gte {ε : Type} (v : JsNum) :
    (do let m ← gte (ε := ε) v; isLeafMatcher m) = pure true := by
  simp +decide [gte, isLeafMatcher, Union_Matcher.tsTag]

/-- Legacy `isLeafMatcher_fieldMatch`: never a leaf, whatever it wraps (M3: every record). -/
theorem isLeafMatcher_fieldMatch_rec {ε : Type} (r : Record_MatcherFieldMatch) :
    isLeafMatcher (ε := ε) (.FieldMatch r) = pure false := by
  simp [isLeafMatcher, Union_Matcher.tsTag]

theorem isLeafMatcher_fieldMatch {ε : Type} (field : JsString) (inner : Union_Matcher) :
    (do let m ← fieldMatch (ε := ε) field inner; isLeafMatcher m) = pure false := by
  simp [fieldMatch, isLeafMatcher_fieldMatch_rec]

/-- Legacy `isLeafMatcher_someMatch`. -/
theorem isLeafMatcher_someMatch {ε : Type} (inner : Union_Matcher) :
    (do let m ← someMatch (ε := ε) inner; isLeafMatcher m) = pure false := by
  simp [someMatch, isLeafMatcher, Union_Matcher.tsTag, ne_fm_sm]

/-- Legacy `isLeafMatcher_everyMatch`. -/
theorem isLeafMatcher_everyMatch {ε : Type} (inner : Union_Matcher) :
    (do let m ← everyMatch (ε := ε) inner; isLeafMatcher m) = pure false := by
  simp [everyMatch, isLeafMatcher, Union_Matcher.tsTag, ne_fm_em, ne_sm_em]

/-! ## `fieldMatchField` -/

/-- Over the constructor: the outermost `FieldMatch`'s field, never descending (M3, M4). -/
theorem fieldMatchField_rec {ε : Type} (r : Record_MatcherFieldMatch) :
    fieldMatchField (ε := ε) (.FieldMatch r) = pure r.field := by
  simp [fieldMatchField, Union_Matcher.tsTag, Union_Matcher.tsAs_FieldMatch, Option.getDM]

/-- Legacy `fieldMatchField_roundtrip`, for every inner matcher at any depth. -/
theorem fieldMatchField_roundtrip {ε : Type} (field : JsString) (inner : Union_Matcher) :
    (do let m ← fieldMatch (ε := ε) field inner; fieldMatchField m) = pure field := by
  simp [fieldMatch, fieldMatchField_rec]

/-- Legacy `fieldMatchField_eq`: a non-`FieldMatch` answers `""`. -/
theorem fieldMatchField_eq {ε : Type} (ref : ValueRef) :
    (do let m ← eq (ε := ε) ref; fieldMatchField m) = pure (JsString.ofUtf16 "") := by
  have h : JsString.ofUtf16 "Eq" ≠ JsString.ofUtf16 "FieldMatch" := by decide
  simp [eq, fieldMatchField, Union_Matcher.tsTag, h]

/-- Legacy `fieldMatchField_nested`: a `FieldMatch` two levels deep, built by the builders. -/
theorem fieldMatchField_nested {ε : Type} (ref : ValueRef) :
    (do
      let i ← eq (ε := ε) ref
      let b ← fieldMatch (JsString.ofUtf16 "b") i
      let a ← fieldMatch (JsString.ofUtf16 "a") b
      fieldMatchField a) = pure (JsString.ofUtf16 "a") := by
  simp [eq, fieldMatch, fieldMatchField_rec]

/-! ## `matcherDepth` (a `partial_fixpoint`) -/

/-- A leaf (any tag but the three wrappers) has depth `0`. -/
theorem matcherDepth_leaf {ε : Type} (m : Union_Matcher)
    (h1 : m.tsTag ≠ JsString.ofUtf16 "FieldMatch") (h2 : m.tsTag ≠ JsString.ofUtf16 "SomeMatch")
    (h3 : m.tsTag ≠ JsString.ofUtf16 "EveryMatch") :
    matcherDepth (ε := ε) m = pure (JsNum.int 0) := by
  rw [matcherDepth]; simp [h1, h2, h3]

/-- Legacy `matcherDepth_eq`. -/
theorem matcherDepth_eq {ε : Type} (ref : ValueRef) :
    (do let m ← eq (ε := ε) ref; matcherDepth m) = pure (JsNum.int 0) := by
  simp only [eq_def, pure_bind]
  apply matcherDepth_leaf <;> simp only [Union_Matcher.tsTag] <;> decide

/-- Over the constructor: a `FieldMatch` adds one (JS `1 + d`) to its inner depth (M1). -/
theorem matcherDepth_fieldMatch_rec {ε : Type} (r : Record_MatcherFieldMatch) :
    matcherDepth (ε := ε) (.FieldMatch r) =
      (do let d ← matcherDepth r.matcher; JsNum.add (JsNum.int 1) d) := by
  rw [matcherDepth]
  simp [Union_Matcher.tsTag, Union_Matcher.tsAs_FieldMatch, Option.getDM]

theorem matcherDepth_someMatch_rec {ε : Type} (r : Record_MatcherSomeMatch) :
    matcherDepth (ε := ε) (.SomeMatch r) =
      (do let d ← matcherDepth r.matcher; JsNum.add (JsNum.int 1) d) := by
  rw [matcherDepth]
  simp [Union_Matcher.tsTag, Union_Matcher.tsAs_SomeMatch, Option.getDM, ne_fm_sm]

theorem matcherDepth_everyMatch_rec {ε : Type} (r : Record_MatcherEveryMatch) :
    matcherDepth (ε := ε) (.EveryMatch r) =
      (do let d ← matcherDepth r.matcher; JsNum.add (JsNum.int 1) d) := by
  rw [matcherDepth]
  simp [Union_Matcher.tsTag, Union_Matcher.tsAs_EveryMatch, Option.getDM, ne_fm_em, ne_sm_em]

/-- Legacy `matcherDepth_fieldMatch`, for every inner matcher (M1: JS addition). -/
theorem matcherDepth_fieldMatch {ε : Type} (field : JsString) (inner : Union_Matcher) :
    (do let m ← fieldMatch (ε := ε) field inner; matcherDepth m) =
      (do let d ← matcherDepth inner; JsNum.add (JsNum.int 1) d) := by
  simp only [fieldMatch_def, pure_bind]
  exact matcherDepth_fieldMatch_rec _

/-- Legacy `matcherDepth_someMatch`. -/
theorem matcherDepth_someMatch {ε : Type} (inner : Union_Matcher) :
    (do let m ← someMatch (ε := ε) inner; matcherDepth m) =
      (do let d ← matcherDepth inner; JsNum.add (JsNum.int 1) d) := by
  simp only [someMatch_def, pure_bind]
  exact matcherDepth_someMatch_rec _

/-- Legacy `matcherDepth_everyMatch`. -/
theorem matcherDepth_everyMatch {ε : Type} (inner : Union_Matcher) :
    (do let m ← everyMatch (ε := ε) inner; matcherDepth m) =
      (do let d ← matcherDepth inner; JsNum.add (JsNum.int 1) d) := by
  simp only [everyMatch_def, pure_bind]
  exact matcherDepth_everyMatch_rec _

/-- The legacy `1 + depth` in integers, under the domain premise that the inner depth is an
integer `d` and `1 + d` is a safe integer (M1). -/
theorem matcherDepth_step_int {ε : Type} {d : Int} (hd : JsNum.safeInt d) (h1d : JsNum.safeInt (1 + d)) :
    (JsNum.add (JsNum.int 1) (JsNum.int d) : JsResult ε JsNum) = pure (JsNum.int (1 + d)) :=
  JsNum.add_int_safe (by simp [JsNum.safeInt, JsNum.MAX_SAFE]) hd h1d

/-- Legacy `matcherDepth_three_layers`: `FieldMatch` over `SomeMatch` over `EveryMatch` over a
leaf has depth `3`. -/
theorem matcherDepth_three_layers {ε : Type} (ref : ValueRef) :
    (do
      let l ← eq (ε := ε) ref
      let e ← everyMatch l
      let s ← someMatch e
      let f ← fieldMatch (JsString.ofUtf16 "a") s
      matcherDepth f) = pure (JsNum.int 3) := by
  simp only [eq_def, everyMatch_def, someMatch_def, fieldMatch_def, pure_bind,
    matcherDepth_fieldMatch_rec, matcherDepth_someMatch_rec, matcherDepth_everyMatch_rec]
  rw [matcherDepth_leaf (ε := ε) (.Eq { ref := ref }) (by simp only [Union_Matcher.tsTag]; decide)
    (by simp only [Union_Matcher.tsTag]; decide) (by simp only [Union_Matcher.tsTag]; decide)]
  simp only [pure_bind]
  rw [matcherDepth_step_int (by simp [JsNum.safeInt, JsNum.MAX_SAFE]) (by simp [JsNum.safeInt, JsNum.MAX_SAFE])]
  simp only [pure_bind]
  rw [matcherDepth_step_int (by simp [JsNum.safeInt, JsNum.MAX_SAFE]) (by simp [JsNum.safeInt, JsNum.MAX_SAFE])]
  simp only [pure_bind]
  rw [matcherDepth_step_int (by simp [JsNum.safeInt, JsNum.MAX_SAFE]) (by simp [JsNum.safeInt, JsNum.MAX_SAFE])]
  rfl

/-! ## `matcherKind` (a `switch` with a fall-through) -/

/-- Legacy `matcherKind_eq`. -/
theorem matcherKind_eq {ε : Type} (ref : ValueRef) :
    (do let m ← eq (ε := ε) ref; matcherKind m) = pure (JsString.ofUtf16 "eq") := by
  simp +decide [eq, matcherKind, Union_Matcher.tsTag, List.findSomeM?]

/-- Legacy `matcherKind_exists`. -/
theorem matcherKind_exists {ε : Type} :
    (do let m ← «exists» (ε := ε); matcherKind m) = pure (JsString.ofUtf16 "exists") := by
  simp +decide [«exists», matcherKind, Union_Matcher.tsTag, List.findSomeM?]

/-- Legacy `matcherKind_fieldMatch`, for every inner matcher. -/
theorem matcherKind_fieldMatch {ε : Type} (field : JsString) (inner : Union_Matcher) :
    (do let m ← fieldMatch (ε := ε) field inner; matcherKind m) =
      pure (JsString.ofUtf16 "field") := by
  simp +decide [fieldMatch, matcherKind, Union_Matcher.tsTag, List.findSomeM?]

/-- Legacy `matcherKind_everyMatch`: the LAST case, for every inner matcher. -/
theorem matcherKind_everyMatch {ε : Type} (inner : Union_Matcher) :
    (do let m ← everyMatch (ε := ε) inner; matcherKind m) =
      pure (JsString.ofUtf16 "every") := by
  simp +decide [everyMatch, matcherKind, Union_Matcher.tsTag, List.findSomeM?]

/-- New: the emitted fall-through `failModel` is unreachable; every tag answers. -/
theorem matcherKind_total {ε : Type} (m : Union_Matcher) :
    ∃ k, matcherKind (ε := ε) m = pure k := by
  cases m <;> exact ⟨_, by simp +decide [matcherKind, Union_Matcher.tsTag, List.findSomeM?]; rfl⟩

end TsLeanProofs.MatcherUnion
