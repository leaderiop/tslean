---
id: T-P0-19
title: "Generic monomorphization"
phase: P0
lane: front
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T02:20:00Z
size: M
priority: normal
depends_on: [T-P0-08, T-P0-18]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/mono.test.ts"
kpis: [TSL-C1]
adrs: [ADR-EL-004]
evidence: []
---

# T-P0-19 — Generic monomorphization

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-08](T-P0-08-lower-functions-modules.md), [T-P0-18](T-P0-18-thrown-types.md)
> **Unblocks:** [T-P0-13](T-P0-13-census-v2.md), [T-P0-14](T-P0-14-corpus-parity.md)

## Goal

Generic functions and types are instantiated per distinct type-argument tuple found at call sites (via `getResolvedSignature` / `getTypeArguments`), with deterministic instance names, so TSIR v0 never contains unresolved type parameters (08 D-10).

## Why

The legacy census refuses generics often (E012 is the second most frequent code, EV-03). 08 D-10 decided to monomorphize, but no task did it (review I11).

## Read first

- [08 D-10](../../../../.research/08-review.md)
- Charon's optional monomorphization (arXiv 2410.18042)

## Deliverables

- `mono.ts` + tests (a generic helper used at two types → two instances; a recursive generic → refusal if unbounded)

## Instructions

1. The instance name is the base name plus a stable, sorted encoding of the type arguments (the T-P0-05 naming scheme).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/mono.test.ts` passes
- [ ] the qadi census E012-equivalent refusals drop (report before/after)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Polymorphic recursion can explode. Cap the instances per declaration (default 16) and refuse beyond that.

## Out of scope

- Higher-rank generics (refused)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
