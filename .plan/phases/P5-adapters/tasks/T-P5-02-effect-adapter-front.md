---
id: T-P5-02
title: "Effect adapter in the front-end (registry and lowering)"
phase: P5
lane: adapters
status: in-progress
owner: omp-adapters
claimed_at: 2026-09-29T19:44Z
ccr: CCR-EL-156
size: L
priority: normal
depends_on: [T-P5-01, T-P0-09]
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/fixtures/effect-adapter/**"
  - "packages/front/src/registry/effect.ts"
  - "packages/front/src/registry/index.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/lower-gen.test.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - ".plan/phases/P0-front-end/tasks/T-P0-53-tuple-element-flags.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-54-scope-outlives-function.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/EffectDataGuards.lean"
  - "proof/TsLeanProofs.lean"
kpis: [TSL-C1]
adrs: [ADR-EL-016, ADR-EL-005]
evidence: []
---

# T-P5-02 — Effect adapter in the front-end (registry and lowering)

> **Status:** `todo` · **Size:** L · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-01](T-P5-01-effect-adapter-spec.md), [T-P0-09](../../P0-front-end/tasks/T-P0-09-lower-generators.md)
> **Unblocks:** [T-P5-07](T-P5-07-schema-inputs.md), [T-P5-03b](T-P5-03b-effect-translate.md), [T-P5-03c](T-P5-03c-effect-drt.md)

## Goal

Registry entries for the modelled Effect surface (by origin: `pkg:effect/Effect#…`, `pkg:effect/Context#Service`, `pkg:effect/Data#TaggedError`, …), and lowering of `genBlock`/`yieldStar`, Effect combinators, service classes and tagged-error classes into TSIR `libCall`/`lib` types per spec 011.

## Why

It replaces the legacy name-based recognition and the svc-0 special cases with origin-based adapter lowering (ADR-EL-005, ADR-EL-016).

## Read first

- `spec/components/011-effect-adapter.md`
- `packages/front/src/lower/gen.ts`

## Deliverables

- `adapters/effect.ts` + registry entries + tests on all 15 Effect fixtures (TSIR validates; no refusals except documented ones)

## Instructions

1. Service ports: the `R` channel type's services become a record type in TSIR (one field per service, each a record of operations).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/adapter-effect.test.ts` passes
- [ ] the 15 fixtures produce TSIR with 0 unexpected refusals (list any expected ones in the P5 exit report)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Class-based services (`class X extends Context.Service<…>()(…)`) extend a *library* class. That's allowed via the adapter even though user class inheritance is refused (E121).

## Out of scope

- Lean side (T-P5-03a) and translator side (T-P5-03b)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
