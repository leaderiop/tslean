/-!
# NumberGuardErasure — INV-PILOT-026 (CCR-EL-078/081, SUB-R-186/192)

`Number.isInteger`/`Number.isFinite`/`Number.isNaN` (E020), qadi's own
`Number.isInteger(permits) && permits > 0` idiom (RetryingLayer.ts/
DecisionSinkFeed.ts) and `Gte`/`Lt`'s own `Number.isFinite` Infinity guard
(Matcher.ts, CCR-QD-115) / `clampRelationshipDepth`'s own `Number.isNaN`
guard (Evaluate.ts).

Lowers to a CONSTANT (`true` for `isInteger`/`isFinite`, `false` for
`isNaN`), never inspecting the argument — SOUND given an ALREADY-
established convention, not a new approximation: every TS `number` this
dialect ever sees is already erased to `Nat`, and a Lean `Nat` cannot
represent a fractional value, `Infinity`, or `NaN` in the first place —
there is no `Nat` value for which any of these three predicates could
ever answer otherwise. `isValidPermits_reduces_to_positivity` and
`isBoundedValue_reduces_to_ge` make this reduction EXPLICIT: the guard
provably contributes nothing beyond the arithmetic comparison it guards,
for any `Nat`-typed input.

That convention is now a DECLARED assumption, not a silent one: every
verification report whose fixture lowers `number` to `Nat` carries the
`ASM-NUM-NAT` assumption (SUB-R-018, CCR-EL-110) — non-negative integers
only, saturating subtraction, no fractions / `NaN` / `Infinity` (EV-04).
These theorems are therefore claims about the Nat MODEL, not about JS
`Number` semantics: their scope is exactly the model the assumption
declares, and they are vacuous about any input that model cannot
represent.

`isValidPermits`/`isBoundedValue`/`clampDepth` are SYNTHETIC demos, not
byte-faithful to a specific real qadi function. Nothing here is
recursive, so every proof is plain `rfl` or `simp`.
-/

open EL.NumberGuardErasure

theorem isValidPermits_reduces_to_positivity (permits : Nat) :
    isValidPermits permits = (permits > 0) := by simp [isValidPermits]

theorem isValidPermits_zero : isValidPermits 0 = false := rfl

theorem isValidPermits_positive : isValidPermits 3 = true := rfl

theorem isBoundedValue_reduces_to_ge (value bound : Nat) :
    isBoundedValue value bound = (value >= bound) := by simp [isBoundedValue]

theorem clampDepth_id (depth : Nat) : clampDepth depth = depth := rfl

theorem clampDepth_concrete : clampDepth 5 = 5 := rfl

theorem isInvalidPermits_is_negation (permits : Nat) :
    isInvalidPermits permits = !isValidPermits permits := rfl

theorem isInvalidPermits_reduces_to_not_positive (permits : Nat) :
    isInvalidPermits permits = !(permits > 0) := by simp [isInvalidPermits]
