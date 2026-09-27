---
id: T-P0-09
title: "Lowering: generator blocks and registered library blocks"
phase: P0
lane: front
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-27T18:12Z
size: M
priority: normal
depends_on: [T-P0-08]
human_gate: null
touches:
  - "packages/front/src/lower/gen.ts"
  - "packages/front/test/lower-gen.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/front/src/registry/effect.ts"
  - "packages/front/src/lower/expr.ts"
kpis: []
adrs: [ADR-EL-016, ADR-EL-005]
evidence: []
ccr: CCR-EL-122
---

# T-P0-09 — Lowering: generator blocks and registered library blocks

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-08](T-P0-08-lower-functions-modules.md)
> **Unblocks:** [T-P0-14](T-P0-14-corpus-parity.md), [T-P5-02](../../P5-adapters/tasks/T-P5-02-effect-adapter-front.md)

## Goal

`function*` bodies passed to a registered library entry (e.g. `pkg:effect/Effect#gen`) lower to a `genBlock` whose `yield*` points are `yieldStar` expressions. Generators not owned by a registry entry are refused.

## Why

8 corpus fixtures use `Effect.gen` (08 T11). The front-end must carry them faithfully for parity (T-P0-14), while their semantics belong to the Effect adapter (P5, ADR-EL-016). This keeps Effect out of the core.

## Read first

- `fixtures/apps/payment-service.ts`, `ledger-service.ts`, `authorization-service.ts` (Effect.gen users)
- [TSIR outline › genBlock / yieldStar](../../../reference/TSIR-v0-outline.md)

## Deliverables

- `gen.ts`; `registry/effect.ts` with `pkg:effect/Effect#gen` marked `status: 'block-owner'`; refusal E251 for unowned generators; tests

## Instructions

1. Recognize the call by origin (never by text). Lower the generator function's body with the statement lowering, allowing `yield*` only inside.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/lower-gen.test.ts` passes
- [ ] all 8 Effect.gen fixtures produce TSIR (validated) with `genBlock` nodes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `yield` without `*` is refused in v0.

## Out of scope

- Effect semantics (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
