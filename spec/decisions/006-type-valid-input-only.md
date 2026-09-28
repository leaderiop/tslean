# ADR-EL-006: Only type-valid input is verified: error-category diagnostics refuse; plugin suggestions are advisory; `strict` is required
> **Status:** Accepted — accepted at the P0 exit (CCR-EL-130, `.plan/reports/P0-exit.md`).
> **Date:** 2026-09-26
> **Extracted-from:** [EV-05](../../.research/evidence/EVIDENCE-LOG.md#ev-05-the-extractor-accepts-code-that-tsc-rejects) and [EV-20](../../.research/evidence/EVIDENCE-LOG.md#ev-20-semantic-diagnostics-include-effect-language-service-suggestions)
> **Change:** CCR-EL-092

## Context

The legacy extractor accepts declarations and annotations without consulting the checker. EV-05 found strict type errors in 10 of 47 accepted fixtures, including wrong Effect error channels, unsatisfied service requirements, unsafe indexing, and optional/required mismatches. Proofs over those translations can therefore describe a declared type that the TypeScript program does not inhabit.

Not every diagnostic should block verification. On a type-valid real project, the checker API also returned Effect language-service suggestions in the 377xxx range while `tsc --noEmit` exited successfully (EV-20). Treating every diagnostic as an error would reject clean projects for advisory style or API guidance.

## Decision

The project loader requires TypeScript `strict` mode for every verified project and checks the strictness options on which TSIR soundness depends, including `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Syntactic, binding, and semantic diagnostics in the TypeScript `Error` category refuse affected input before lowering. Diagnostics from plugins and all non-error categories are reported as advisory information and do not change the verification verdict.

```text
DiagnosticCategory.Error     -> refuse before TSIR lowering
Warning/Suggestion/Message   -> retain as advisory evidence
missing required strict flag -> refuse project configuration
```

The gate uses the pinned compiler's own category and code data; it does not infer severity from numeric ranges or message text. Assertions, unchecked boundaries, and other accepted trust points are handled separately in the assumption register and never used to excuse a type error.

## Alternatives considered

- **Continue syntax-only extraction and trust declared annotations.** This lost because EV-05 demonstrates accepted programs whose declared Effect and object types contradict the checker.
- **Refuse on every diagnostic returned by the API.** This lost because EV-20 shows advisory Effect suggestions coexist with a clean `tsc` result and are not evidence of an ill-typed program.
- **Allow non-strict projects and record one broad assumption.** This lost because unchecked indexed access, optional properties, and nullability directly change runtime cases that the translated model must represent.

## Consequences

**Positive**: verification starts from programs accepted by the configured TypeScript compiler; incorrect annotations and missing strictness cannot silently narrow the modeled behavior; advisory tooling remains usable.

**Negative**: projects must remediate type errors and adopt the required strictness options before verification; some currently accepted fixtures will be refused until fixed.

**Trade-off accepted**: the tool covers fewer inputs initially so that a PROVEN claim is never built on a program the TypeScript checker rejects.
