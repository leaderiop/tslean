import TsLean
import TsLeanCorpus.Apps.IterativeJsonDepthGuard

/-!
# IterativeJsonDepthGuard — proofs over the GENERATED corpus (T-P2-23), partly BLOCKED

`fixtures/apps/iterative-json-depth-guard.ts` has two declarations. After T-P0-45:

| Declaration | Status | Legacy theorems |
| --- | --- | --- |
| `isPlainObject` | extracted, emitted | 2: `isPlainObject_arr`, `isPlainObject_obj` (proved below) |
| `exceedsJsonDepth` (the `while` loop over an explicit stack) | **refused `TSL-E101`** at 51:5 | 5: BLOCKED |

`exceedsJsonDepth` stays refused because its stack frames `{ readonly value: unknown; readonly depth: number }` are a
record that STORES an `unknown` value: a pass-through, not an inspection, which T-P0-45 refuses by design (its handoff,
"Still refused"). There is no emitted loop, so the five loop theorems (`exceedsJsonDepthRec_leaf_null`,
`exceedsJsonDepth_arr_empty`, `exceedsJsonDepth_obj_empty`, `exceedsJsonDepthRec_mono`, `exceedsJsonDepth_mono`) cannot
be stated over the program, and they are NOT proved over a recursive resynthesis of the loop (J5: that was the legacy
extractor's artefact, and the acceptance of T-P2-23 forbids it). Their per-theorem plan (the T-P1-10 pattern:
termination measure = total size of the stacked values, invariant over the stack) and the follow-up tasks are in
`.plan/reports/P2-proof-port/T-P2-23.md`. The import keeps this file building against the emitted module, so a change of
its emission is noticed here.
-/

namespace TsLeanProofs.IterativeJsonDepthGuard

open TsLean TsLean.Spec TsLeanCorpus.Apps.IterativeJsonDepthGuard

attribute [local simp] TsLean.Spec.pure_inj

/-- Legacy `isPlainObject_arr`: the predicate excludes arrays (the NS-01 fix the fixture's doc comment describes). -/
theorem isPlainObject_arr {ε : Type} (xs : List Unknown) :
    (isPlainObject (.arr xs) : JsResult ε Bool) = pure false := rfl

/-- Legacy `isPlainObject_obj`. -/
theorem isPlainObject_obj {ε : Type} (fs : List (JsString × Unknown)) :
    (isPlainObject (.obj fs) : JsResult ε Bool) = pure true := rfl

/-- The whole predicate (not in the legacy set): `true` exactly of an ordinary object or an `other` object (a `Date`, a
`Map`: Node `isPlainObject(new Date())` is `true`), as for `JsonPredicates.isPlainObject_iff` (D1). -/
theorem isPlainObject_iff {ε : Type} (v : Unknown) :
    (isPlainObject v : JsResult ε Bool) = pure true ↔ (∃ fs, v = .obj fs) ∨ v = .other .object := by
  have h : (isPlainObject v : JsResult ε Bool) =
      pure (decide (Unknown.typeTag v = .object) && !Unknown.isNull v && !Unknown.isArray v) := by
    cases v with
    | other t => cases t <;> rfl
    | _ => rfl
  rw [h]
  cases v with
  | other t => cases t <;> simp [Unknown.typeTag, Unknown.isNull, Unknown.isArray]
  | _ => simp [Unknown.typeTag, Unknown.isNull, Unknown.isArray]

end TsLeanProofs.IterativeJsonDepthGuard
