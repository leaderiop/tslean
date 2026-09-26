# ADR-EL-014: Differential random testing with the `tsl-value/0` encoding is the translation-validation gate
> **Status:** Proposed
> **Date:** 2026-09-26
> **Extracted-from:** [research review D-8](../../.research/08-review.md#5-design-decisions-resolving-the-contradictions) and [Aeneas for TypeScript §6](../../.research/07-aeneas-for-typescript.md#6-where-ts-lean-can-beat-aeneas-on-trust-drt-built-in)
> **Change:** CCR-EL-096

## Context

The front-end, ownership analysis, translator, and builtin models are project-owned trusted transformations. Kernel checking validates the emitted theorem but does not by itself show that generated Lean has the same runtime behavior as the original TypeScript.

## Decision

Differential random testing is the translation-validation gate. The harness derives seeded inputs, runs the real TypeScript function and the generated Lean oracle, and compares their results and observable post-state through the canonical tagged `tsl-value/0` encoding.

The encoding preserves `−0`, `NaN`, both infinities, `undefined` versus a missing property, object identity identifiers, thrown values, and post-state of mutated arguments. Heap-graph generators include shared references to exercise ownership refusals, and function-typed inputs use tabulated finite functions. Lean `fail` and divergence are classified as out of model rather than conflated. Reports state case count, seed, generator coverage, and known blind spots.

## Alternatives considered

- **Compare ordinary JSON values.** This lost because JSON erases numeric edge cases, `undefined`, identity, and missing properties.
- **Test only the TypeScript or only the Lean side.** This lost because neither detects a disagreement between program and translation.
- **Treat a green DRT run as a proof.** This lost because sampled testing cannot establish an unbounded theorem.

## Consequences

**Positive**: model and translation divergences receive reproducible runtime witnesses, including aliasing and post-state defects.

**Negative**: the harness and encoding add maintenance cost, and finite generators cannot cover every behavior.

**Trade-off accepted**: DRT is mandatory empirical validation and is reported as TESTED, while proof claims remain the Lean kernel's responsibility.
