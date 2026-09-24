/-!
# MatcherUnion — INV-PILOT-019 (CCR-EL-069, SUB-R-179)

The "hand-written discriminated union" slice of "generic type machinery"
(E011): qadi's own `Matcher` idiom (Matcher.ts) — a type alias union of
INLINE `{ _tag: "…"; …fields }` members, hand-written directly rather than
derived via `typeof X.Type` from a backing `Schema.Union` (CCR-EL-068's own
front door, SUB-R-176). `Matcher` is SELF-RECURSIVE (`FieldMatch`/
`SomeMatch`/`EveryMatch` each embed another `Matcher`) — the first
self-recursive union this dialect extracts, lowering to a Lean `inductive`
with a recursive constructor. Scoped to the type plus non-recursive
construction/dispatch this round; a recursive WALK over `Matcher` (real
qadi's own `evaluateMatcher`) needs genuinely new recursion machinery, left
for a follow-up. `eq`/`neq`/…/`isLeafMatcher`/`fieldMatchField` are
SYNTHETIC demos, not byte-faithful to real qadi functions — the same
honest disclosure CCR-EL-066/067/068's own fixtures make.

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

#print axioms isLeafMatcher_fieldMatch
#print axioms fieldMatchField_roundtrip
#print axioms fieldMatchField_nested
