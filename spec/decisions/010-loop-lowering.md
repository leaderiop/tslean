# ADR-EL-010: `for…of` over finite collections becomes Lean `for`; other loops become `partial_fixpoint` definitions; early exit across nested loops is refused
> **Status:** Proposed
> **Date:** 2026-09-26
> **Extracted-from:** [Research review D-1](../../.research/08-review.md#5-design-decisions-resolving-the-contradictions) and [EV-07/EV-22](../../.research/evidence/EVIDENCE-LOG.md#ev-07-lean-434-capabilities-the-blueprint-relies-on)
> **Change:** CCR-EL-094

## Context

The design material proposed incompatible loop strategies: rewrite loops to folds, emit Lean `for` loops with invariants, or lower everything through recursion. A single policy is required so control flow has one documented meaning and the translator does not resume the legacy pattern of algorithm-specific resynthesis.

EV-22 proved that a TS-shaped finite `for…of` loop with checked effects works in the chosen `JsResult` carrier using a loop invariant. EV-07 established `partial_fixpoint` feasibility for the general recursive case on the pinned toolchain.

## Decision

A `for…of` over a finite array, list, tuple, or statically bounded range lowers to Lean `for` in `JsResult`. Loop-carried mutable locals become the Lean loop state, and proofs supply invariants through the `TsLean.Spec` facade.

`while`, `do…while`, `for (;;)` and recursion without a structural decrease lower to local `partial_fixpoint` definitions over `JsResult`. Their `.run = none` case remains divergence, and termination is proved separately under an explicit measure or precondition.

V1 refuses control flow whose meaning cannot be preserved by this lowering: `return` that exits from inside a nested loop, labeled `break` or `continue` targeting an outer loop, and other non-local early exits across loop boundaries. It also refuses a `for…of` loop whose body can mutate the array being iterated. JavaScript array iteration is live and can observe appended elements, while the Tier-1 model iterates a finite snapshot; accepting such a loop would silently change its trace.

## Alternatives considered

- **Rewrite every loop into a collection fold.** This lost because many loops have early exits or multiple loop-carried values, and source-specific fold recognition repeats the frozen idiom strategy.
- **Use Lean `for` for every loop.** This lost because unbounded `while` and general recursion are not justified as finite iteration.
- **Use `partial_fixpoint` for every finite loop.** This lost because it discards structural finiteness and makes ordinary invariant proofs unnecessarily indirect.
- **Model live array iterators in Tier 1.** This lost because it requires aliasing and heap mutation semantics reserved for later ownership work.

## Consequences

**Positive**: finite loops get direct invariant proofs; general loops preserve possible divergence; the translation rule depends on control-flow structure rather than project idioms.

**Negative**: some valid JavaScript control flow and self-mutating iterations are refused in v1, and termination proofs remain a separate burden.

**Trade-off accepted**: the supported loop subset has explicit, reviewable semantics instead of silently approximating non-local exits or live mutation.
