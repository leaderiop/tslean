# ADR-EL-007: Translated code lives in `JsResult ε α := ExceptT (JsFault ε) Option α`; recursion and general loops use `partial_fixpoint`
> **Status:** Accepted
> **Date:** 2026-09-26
> **Extracted-from:** [EV-07, EV-21 and EV-22](../../.research/evidence/EVIDENCE-LOG.md#ev-07-lean-434-capabilities-the-blueprint-relies-on)
> **Change:** CCR-EL-094, CCR-EL-117
> **Planned change (CCR-EL-415):** [ADR-EL-020](./020-state-and-heap-by-type.md) (Proposed) gives a carrier with state to a function that uses a state cell (T-P10-01, T-P10-02), draws an unknown bit for the identity of objects (T-P10-05), calls outside code whose result is new at each call (T-P11-26) or uses the heap (T-P12-03), and to each of its callers, when that task lands; every other function stays in `JsResult`. [ADR-EL-019](./019-binary64-numbers.md) (Proposed) ends the use of the three number errors if its trial passes, when T-P11-05 lands. Until then this text holds in full.

## Context

Translated TypeScript must distinguish a normal result, a catchable JavaScript throw, leaving the supported semantic model, and divergence. The same carrier must support ordinary `do` notation, verification-condition generation, and non-tail recursion through Lean's `partial_fixpoint`.

EV-07 showed that plain `Except` handles values and errors but lacks the `MonoBind` instance required by non-tail `partial_fixpoint`. `Option` has the required order structure but no error channel. EV-22 then compiled and proved a checked `for…of` loop over `ExceptT String Option` on the pinned Lean 4.34.0 toolchain, without `sorry` or non-standard axioms.

## Decision

The foundational carrier is:

```lean
inductive ModelError where
  | unsafeNumber | nonIntegral | signOfZero | unsupported

inductive JsFault (ε : Type) where
  | thrown (error : ε)
  | model (error : ModelError)

abbrev JsResult (ε α : Type) := ExceptT (JsFault ε) Option α
```

`some (.ok value)` is normal return, `some (.error (.thrown error))` is a JavaScript throw, `some (.error (.model error))` records that execution left the supported model, and `none` is divergence. Model errors are proof obligations: a theorem claiming normal execution must establish that its preconditions make them unreachable.

Generated general recursion and general loops use `partial_fixpoint` over `JsResult`. Finite structurally evident operations may use ordinary structural or well-founded recursion. Termination of a partial fixpoint is a separate theorem about `.run ≠ none`; the translator does not disguise partiality as totality. Monadic built-ins used recursively must provide the corresponding `@[partial_fixpoint_monotone]` lemmas.

## Alternatives considered

- **Plain `Except (JsFault ε) α`.** This lost because EV-07 reproduced the missing `MonoBind` obligation for non-tail `partial_fixpoint`.
- **`Option α`.** This lost because a translated throw and a model failure would collapse into divergence.
- **`ExceptT (JsFault ε) (OptionT Id) α`.** This has a WP instance but lost because the tested stack lacks the required `MonoBind` instance.
- **Force every loop and recursive function to terminate during generation.** This lost because termination is a property to prove under program-specific measures and preconditions, not a safe syntactic assumption.

## Consequences

**Positive**: one carrier represents return, throw, model failure, and divergence; Lean's existing `ExceptT`/`Option` instances support the planned recursive and proof workflows; termination claims stay explicit.

**Negative**: every theorem and library combinator must reason through two layers, and recursive monadic combinators need monotonicity support.

**Trade-off accepted**: proof statements become more explicit so generated code never conflates failure with divergence or assumes termination.
