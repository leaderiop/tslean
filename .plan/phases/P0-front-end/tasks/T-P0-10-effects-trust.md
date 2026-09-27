---
id: T-P0-10
title: "Effect summary and trust annotator"
phase: P0
lane: front
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-27T18:15:25Z
size: M
priority: normal
depends_on: [T-P0-08]
human_gate: null
touches:
  - "packages/front/src/effects.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/front/src/extract.ts"
kpis: [TSL-S4]
adrs: [ADR-EL-006, ADR-EL-012]
evidence: []
---

# T-P0-10 — Effect summary and trust annotator

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-08](T-P0-08-lower-functions-modules.md)
> **Unblocks:** [T-P0-12](T-P0-12-cli-extract.md), [T-P3-01](../../P3-ownership/tasks/T-P3-01-ownership-spec.md), [T-P0-18](T-P0-18-thrown-types.md), [T-P0-20](T-P0-20-assumption-lint.md)

## Goal

Every TsirFunction carries an `EffectSummary` (throws, mutated params, mutated captures, async, library effects), and every trust point (`as`, `!`, `any`-typed values, `@ts-ignore`/`@ts-expect-error`, external calls, number inputs) is an `Assumption` in its module.

## Why

The report must never contain a silent trust point (TSL-S4, ADR-EL-006/011). The effect summary drives the translator's pure-vs-monadic choice and P3's ownership analysis.

## Read first

- [TSIR outline › Effect summary, assumptions](../../../reference/TSIR-v0-outline.md)
- [07 §4 type-trust policy](../../../../.research/07-aeneas-for-typescript.md)

## Deliverables

- `effects.ts`: a fixpoint over the call graph (`throws` propagates from callees; externals are conservative `throws: true` unless the contract says otherwise)
- `trust.ts`: a comment scan for `@ts-ignore`/`@ts-expect-error` via `getLeadingCommentRanges`; casts; non-null assertions; `any`
- tests
- summaries and assumptions attached to TSIR in `extract.ts` (review I8)

## Instructions

1. Mutual recursion: iterate to a fixpoint (monotone booleans).
2. Number inputs: every function parameter of type `num` gets a `numberInput` assumption **only if** the task's policy flag says so (default: recorded once per function as 'inputs range over all JS numbers', see the JsNum inputs section).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/effects-trust.test.ts` passes
- [ ] a fixture with `x as Foo` yields exactly one `cast` assumption at the right span
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `@ts-expect-error` on a line that has no error is itself a compile error, so the loader refuses the file anyway. Don't double-report.

## Out of scope

- Using the summaries (P2/P3)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
