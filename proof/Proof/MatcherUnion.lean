/-!
# MatcherUnion — INV-PILOT-019/021 (CCR-EL-069/071, SUB-R-179)

The "hand-written discriminated union" slice of "generic type machinery"
(E011): qadi's own `Matcher` idiom (Matcher.ts) — a type alias union of
INLINE `{ _tag: "…"; …fields }` members, hand-written directly rather than
derived via `typeof X.Type` from a backing `Schema.Union` (CCR-EL-068's own
front door, SUB-R-176). `Matcher` is SELF-RECURSIVE (`FieldMatch`/
`SomeMatch`/`EveryMatch` each embed another `Matcher`) — the first
self-recursive union this dialect extracts, lowering to a Lean `inductive`
with a recursive constructor. `eq`/`neq`/…/`isLeafMatcher`/`fieldMatchField`
are SYNTHETIC demos, not byte-faithful to real qadi functions — the same
honest disclosure CCR-EL-066/067/068's own fixtures make.

`matcherDepth` (CCR-EL-071) is a genuine recursive WALK over `Matcher` —
the follow-up this file's own CCR-EL-069 doc comment named. Lowers via
`termination_by m` / `decreasing_by all_goals (cases m <;> simp_all <;>
omega)` — a well-founded, not structural, definition (`WellFounded.fix`
doesn't reduce via `rfl`), so its own proofs use the SAME `unfold`
discipline CCR-EL-055/056 already established for well-founded recursive
defs: `unfold matcherDepth` (repeated once per concrete nesting level,
`simp` to close) for a concrete witness, `conv => lhs; unfold
matcherDepth; simp` (scoping the unfold to the LHS only) for a theorem
GENERAL over an abstract nested matcher.

Also found and fixed a real Lean gotcha along the way: `exists` (the TS
constructor's own name, `Matcher.ts`'s own `exists()`) is a RESERVED Lean 4
keyword (`exists x, p x` is valid alternate binder syntax for `∃ x, p x`) —
`LEAN_KEYWORDS` (emitLean.ts) didn't have it, so the generated `def exists`
failed to parse. Added `exists`/`forall` to the escape set (`leanId` renames
to `exists_`); referenced as `exists_` below.
-/

open EL.MatcherUnion

theorem isLeafMatcher_eq (ref : ValueRef) : isLeafMatcher (eq ref) = true := rfl

theorem isLeafMatcher_exists : isLeafMatcher exists_ = true := rfl

theorem isLeafMatcher_gte (v : Nat) : isLeafMatcher (gte v) = true := rfl

/-- General over EVERY nested matcher: `FieldMatch` is never a leaf,
regardless of what it wraps. -/
theorem isLeafMatcher_fieldMatch (field : String) (inner : Matcher) :
    isLeafMatcher (fieldMatch field inner) = false := rfl

theorem isLeafMatcher_someMatch (inner : Matcher) : isLeafMatcher (someMatch inner) = false := rfl

theorem isLeafMatcher_everyMatch (inner : Matcher) : isLeafMatcher (everyMatch inner) = false := rfl

/-- General over EVERY nested matcher, at ANY depth (the field name is read
off the OUTERMOST `FieldMatch` alone, never descending). -/
theorem fieldMatchField_roundtrip (field : String) (inner : Matcher) :
    fieldMatchField (fieldMatch field inner) = field := rfl

theorem fieldMatchField_eq (ref : ValueRef) : fieldMatchField (eq ref) = "" := rfl

/-- A `FieldMatch` nested two levels deep — the recursive constructor is
genuinely usable, not just declared. -/
theorem fieldMatchField_nested (ref : ValueRef) :
    fieldMatchField (fieldMatch "a" (fieldMatch "b" (eq ref))) = "a" := rfl

-- `matcherDepth` is a WELL-FOUNDED (not structural) recursive def
-- (`termination_by`/`decreasing_by`, above the fixture's own generated
-- model) — `unfold matcherDepth` alone leaves `eq`/`fieldMatch`/…'s own
-- constructor-wrapping calls opaque (they're SEPARATE, ordinary `def`s,
-- never auto-unfolded by `matcherDepth`'s own equation lemma), so the
-- match on `matcherDepth`'s argument can't fire until THOSE unfold too —
-- every proof below unfolds the constructor helper(s) FIRST.

theorem matcherDepth_eq (ref : ValueRef) : matcherDepth (eq ref) = 0 := by
  unfold eq
  unfold matcherDepth
  simp

/-- General over EVERY nested matcher: wrapping in ONE `FieldMatch` always
adds exactly 1 to whatever the inner matcher's own depth is. -/
theorem matcherDepth_fieldMatch (field : String) (inner : Matcher) :
    matcherDepth (fieldMatch field inner) = 1 + matcherDepth inner := by
  unfold fieldMatch
  conv => lhs; unfold matcherDepth
  simp

theorem matcherDepth_someMatch (inner : Matcher) : matcherDepth (someMatch inner) = 1 + matcherDepth inner := by
  unfold someMatch
  conv => lhs; unfold matcherDepth
  simp

theorem matcherDepth_everyMatch (inner : Matcher) : matcherDepth (everyMatch inner) = 1 + matcherDepth inner := by
  unfold everyMatch
  conv => lhs; unfold matcherDepth
  simp

/-- Three real layers (`FieldMatch` wrapping `SomeMatch` wrapping
`EveryMatch` wrapping a leaf) — the recursion is genuinely usable through
MULTIPLE distinct constructors, not just one repeated. -/
theorem matcherDepth_three_layers (ref : ValueRef) :
    matcherDepth (fieldMatch "a" (someMatch (everyMatch (eq ref)))) = 3 := by
  unfold fieldMatch someMatch everyMatch eq
  unfold matcherDepth
  unfold matcherDepth
  unfold matcherDepth
  unfold matcherDepth
  simp

-- `matcherKind`/`valueRefKind` (CCR-EL-072, SUB-R-180) — plain, non-
-- recursive `switch` desugarings, so `rfl` applies directly (no `unfold`
-- discipline needed, unlike `matcherDepth`'s well-founded def above).

theorem matcherKind_eq (ref : ValueRef) : matcherKind (eq ref) = "eq" := rfl

theorem matcherKind_exists : matcherKind exists_ = "exists" := rfl

theorem matcherKind_fieldMatch (field : String) (inner : Matcher) : matcherKind (fieldMatch field inner) = "field" := rfl

/-- General over the LAST case (`EveryMatch`) — the one branch this
`switch` has NO explicit tag-check for (SUB-R-180's own "no default,
last case becomes the plain `else`" rule) — still correct for ANY
nested matcher. -/
theorem matcherKind_everyMatch (inner : Matcher) : matcherKind (everyMatch inner) = "every" := rfl

theorem valueRefKind_subject (path : String) : valueRefKind (ValueRef.SubjectRef path) = "subject" := rfl

theorem valueRefKind_action : valueRefKind ValueRef.ActionRef = "action" := rfl

/-- All 5 real `ValueRef` tags are covered explicitly, so `default` (the
`"unknown"` arm) is unreachable for any value THIS union can actually
construct — exactly qadi's own `resolveRef`'s situation, whose doc
comment calls the identical arm "unreachable from TypeScript... but not
merely decorative". `LiteralRef` still resolves through its own explicit
case, not the default. -/
theorem valueRefKind_literal (v : Unknown) : valueRefKind (ValueRef.LiteralRef v) = "literal" := rfl

#print axioms isLeafMatcher_fieldMatch
#print axioms fieldMatchField_roundtrip
#print axioms fieldMatchField_nested
#print axioms matcherDepth_fieldMatch
#print axioms matcherDepth_three_layers
#print axioms matcherKind_everyMatch
#print axioms valueRefKind_literal
