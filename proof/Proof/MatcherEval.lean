/-!
# MatcherEval — proof obligations for INV-QD-011/018 (matcher-eval tranche, CCR-EL-054)

Hand-authored proofs over the GENERATED model in `EL.MatcherEval`
(fixtures/apps/matcher-eval.ts — qadi's `Matcher.ts` `evaluateMatcher`
SomeMatch/EveryMatch idiom, flattened to one recursive `MExpr` record whose
own recursive call sits *inside* a `.some()`/`.every()` array callback, not
in tail position). Checked unit = concatenation (Generated ++ this file).

This is the first proof spine over a recursive call nested inside a
higher-order-function argument — `matcher-refs.ts` (CCR-EL-053) only ever
calls itself directly. The termination proof discharges with the identical
`decreasing_by` template CCR-EL-041 introduced: Lean's well-founded
recursion elaborator produces the same per-call-site goal whether the call
sits in a match arm or inside a `List.any`/`List.all` lambda.
-/

open EL.MatcherEval

/-- An absent node never grants. -/
theorem eval_none (values : List Nat) :
    evaluateMExpr none values = false := by simp [evaluateMExpr]

/-- A "gte" leaf applied to a singleton is exactly the scalar comparison
real qadi's `Gte` matcher makes — the corpus's `.every` trick on a
length-one list reduces to plain `v ≥ bound`, with no array indexing. -/
theorem eval_gte_singleton (bound v : Nat) :
    evaluateMExpr (some (MExpr.mk "gte" bound none)) [v] = decide (v ≥ bound) := by
  simp [evaluateMExpr]

/-- The "some" composite is a transparent pass-through into `List.any`: it
grants iff some element, rewrapped as its own singleton, makes the nested
matcher grant. This is the load-bearing structural claim — the recursive
call really does happen from inside the callback, not around it. -/
theorem eval_some_unfolds (inner : Option MExpr) (bound : Nat) (values : List Nat) :
    evaluateMExpr (some (MExpr.mk "some" bound inner)) values
      = values.any (fun v => evaluateMExpr inner [v]) := by
  simp [evaluateMExpr]

/-- The "every" composite is the same pass-through into `List.all`. -/
theorem eval_every_unfolds (inner : Option MExpr) (bound : Nat) (values : List Nat) :
    evaluateMExpr (some (MExpr.mk "every" bound inner)) values
      = values.all (fun v => evaluateMExpr inner [v]) := by
  simp [evaluateMExpr]

/-- `some(gte(b))` flattens through both recursion levels to exactly
`values.any (v ≥ b)` — real qadi's `someMatch(gte(b))` in one equation. -/
theorem some_gte_flattens (bound : Nat) (values : List Nat) :
    evaluateMExpr (some (MExpr.mk "some" bound (some (MExpr.mk "gte" bound none)))) values
      = values.any (fun v => decide (v ≥ bound)) := by
  simp [evaluateMExpr]

/-- `every(gte(b))` is exactly `gte(b)` applied directly to the same values —
wrapping a single-scalar bound check in `everyMatch` changes nothing, the
qadi-documented vacuous-truth-on-`[]` convention included (both sides deny
on the empty list the identical way). -/
theorem every_gte_same_as_gte (bound : Nat) (values : List Nat) :
    evaluateMExpr (some (MExpr.mk "every" bound (some (MExpr.mk "gte" bound none)))) values
      = evaluateMExpr (some (MExpr.mk "gte" bound none)) values := by
  simp [evaluateMExpr]

/-- A concrete witness: `some(gte(3))` grants on `[1, 2, 5]` (5 clears the
bound) and denies on `[1, 2]` (nothing does) — the two-level recursion
through `List.any`'s callback actually computes, not just rewrites. -/
theorem some_gte_three_witness :
    evaluateMExpr (some (MExpr.mk "some" 3 (some (MExpr.mk "gte" 3 none)))) [1, 2, 5] = true
      ∧ evaluateMExpr (some (MExpr.mk "some" 3 (some (MExpr.mk "gte" 3 none)))) [1, 2] = false := by
  constructor <;> simp [evaluateMExpr]
