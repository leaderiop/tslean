# ADR-EL-010: `for…of` over finite collections becomes Lean `for`; other loops become the `partial_fixpoint` loop combinator; early exits are loop outcomes
> **Status:** Proposed
> **Date:** 2026-09-26
> **Extracted-from:** [Research review D-1](../../.research/08-review.md#5-design-decisions-resolving-the-contradictions) and [EV-07/EV-22](../../.research/evidence/EVIDENCE-LOG.md#ev-07-lean-434-capabilities-the-blueprint-relies-on)
> **Change:** CCR-EL-094; amended by CCR-EL-159 (T-P2-32: the implemented lowering carries early exits as outcomes instead of refusing them) and by CCR-EL-274 (T-P2-61: a `try` that assigns locals declared outside it carries them, T-P2-33; `TSL-E505` keeps only the backward-function cases)
> **Owner decision:** the CCR-EL-159 amendment was approved by the human owner on 2026-09-30 (DECISIONS-NEEDED resolution log: "keep the amendment"); the ADR moves Proposed → Accepted in its amended form at T-P2-EXIT.
> **Planned change (CCR-EL-415):** [ADR-EL-020](./020-state-and-heap-by-type.md) (Proposed) keeps the state at a `throw`, which removes the reason of the remaining `TSL-E505` cases when T-P10-02 lands. Until then this text holds in full.

## Context

The design material proposed incompatible loop strategies: rewrite loops to folds, emit Lean `for` loops with invariants, or lower everything through recursion. A single policy is required so control flow has one documented meaning and the translator does not resume the legacy pattern of algorithm-specific resynthesis.

EV-22 proved that a TS-shaped finite `for…of` loop with checked effects works in the chosen `JsResult` carrier using a loop invariant. EV-07 established `partial_fixpoint` feasibility for the general recursive case on the pinned toolchain.

## Decision

A `for…of` over a finite array, list, tuple, or statically bounded range lowers to Lean `for` in `JsResult`. Loop-carried mutable locals become the Lean loop state, and proofs supply invariants through the `TsLean.Spec` facade.

Amendment (CCR-EL-628, T-P6-329): a `for…of` over a tuple is not lowered. A tuple is a Lean product and no list, so the translator refuses the loop `TSL-E500`; sets, strings (by code point) and maps lower as arrays do.

`while`, `do…while` and `for (;;)` lower to `TsLean.Loop.run` (`lean/TsLean/Loop.lean`), one `partial_fixpoint` definition over `JsResult` applied to a function that runs one iteration on the loop state (the loop-carried mutable locals); recursion without a structural decrease lowers to `partial_fixpoint` definitions. The `.run = none` case remains divergence (`run_eq_none_of_invariant` proves it for a loop that never leaves), and termination is proved separately under an explicit measure or precondition. `monotone_run` lets a `partial_fixpoint` function call itself from inside a loop body, so no per-loop local definition is needed.

An iteration ends with `Step.next state` or with a control outcome (`Ctl`: normal, `return v`, `break`/`continue` of an enclosing loop numbered per function). The statement list around the loop re-dispatches the outcome in its own frame, so `return` from inside a nested loop, labeled `break`/`continue` targeting an outer loop, and jumps out of a `try` block keep their JavaScript meaning (amendment, T-P2-32: the original v1 refused them because the lowering then had no way to carry them). A `for…of` whose body is left by a labeled jump from a nested loop is itself lowered through `TsLean.Loop.run` over the remaining list.

V1 refuses control flow whose meaning cannot be preserved by this lowering (EL-COMP-008 translator block): a jump out of a `finally` block (`TSL-E504`), a `try` that assigns a local declared outside it and calls a function that writes back to its arguments, or sits in a function that writes back to its parameters (`TSL-E505`: the write-back travels with the call or the function's own thrown value, where the carried state cannot follow it), and a `switch` `break` that cannot be restructured (`TSL-E506`). It also refuses a `for…of` loop whose body can mutate the array being iterated (`TSL-E306`). JavaScript array iteration is live and can observe appended elements, while the Tier-1 model iterates a finite snapshot; accepting such a loop would silently change its trace.

Amendment (CCR-EL-274, T-P2-61, recording T-P2-33 and T-P2-61): a `try` that assigns locals declared outside it CARRIES them instead of being refused. Its blocks run at the error type `ε × σ`, where `σ` is the tuple of the carried locals: each block rebinds them as `let mut` copies and, after every statement that assigns one, declares the local instance `TsLean.Carry.tag` of their new values, so a throw from any fallible step carries the values at the throw; the handler (`tryCatch` at `ε × σ`) and the finalizer (`tryFinallyState`) start from that state, and `Carry.run` (or `Carry.nest` inside an enclosing carrying `try`) leaves the statement with the carried locals rebound from the final state. A `while`, `for (;;)`, `do … while` or labelled `for…of` lowered to `TsLean.Loop.run` inside such a block runs at the same error type `ε × σ` (`run` and `monotone_run` are generic in `ε`): its iteration is a block of the `try` and re-declares the lift at its start and after every assignment. What stays `TSL-E505` is a carrying `try` that calls a backward function (spec 007) or sits in one: the write-back and the rethrow of the post-state are emitted with the call or the function's own `throw`, and the carried state cannot travel with them.

## Alternatives considered

- **Rewrite every loop into a collection fold.** This lost because many loops have early exits or multiple loop-carried values, and source-specific fold recognition repeats the frozen idiom strategy.
- **Use Lean `for` for every loop.** This lost because unbounded `while` and general recursion are not justified as finite iteration.
- **Use `partial_fixpoint` for every finite loop.** This lost because it discards structural finiteness and makes ordinary invariant proofs unnecessarily indirect.
- **One local `partial_fixpoint` helper definition per loop, taking every free variable as a parameter.** This lost (T-P2-32) to the single combinator: the helper would need the type of every captured local and a place in the enclosing function's `mutual` block, while `TsLean.Loop.run` is one definition with one monotonicity lemma and one reasoning principle.
- **Refuse non-local early exits (the original v1).** Superseded (T-P2-32): the outcome encoding preserves them exactly, and refusing them excluded most real loops (`return` from a search loop).
- **Model live array iterators in Tier 1.** This lost because it requires aliasing and heap mutation semantics reserved for later ownership work.

## Consequences

**Positive**: finite loops get direct invariant proofs; general loops preserve possible divergence; the translation rule depends on control-flow structure rather than project idioms.

**Negative**: some valid JavaScript control flow and self-mutating iterations are refused in v1, and termination proofs remain a separate burden.

**Trade-off accepted**: the supported loop subset has explicit, reviewable semantics instead of silently approximating non-local exits or live mutation.
