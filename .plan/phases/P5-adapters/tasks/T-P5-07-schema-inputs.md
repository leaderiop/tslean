---
id: T-P5-07
title: "Effect Schema as input domains (DRT arbitraries and assumption discharge)"
phase: P5
lane: adapters
status: in-progress
owner: wf10-impl-T-P5-07
claimed_at: "2026-11-30T05:03:35Z"
size: M
priority: normal
depends_on: [T-P5-02, T-P4-03, T-P4-05]
human_gate: null
touches:
  - "packages/drt/src/schema.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/drt/test/schema.test.ts"
kpis: [TSL-S4]
adrs: [ADR-EL-016, ADR-EL-014]
evidence: []
---

# T-P5-07 — Effect Schema as input domains (DRT arbitraries and assumption discharge)

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-02](T-P5-02-effect-adapter-front.md), [T-P4-03](../../P4-drt/tasks/T-P4-03-arbitraries.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

When a verified function's input is decoded by an Effect Schema (`Schema.decodeUnknown…`), DRT generates inputs from the schema (`effect/unstable/arbitrary`), and the report records the input-domain assumption as **discharged by validation** instead of ASSUMED.

## Why

This turns the most common Effect boundary into checked evidence rather than trust, and gives DRT realistic inputs (doc 05-B, `@effect/vitest` `it.prop`).

## Read first

- `node_modules/effect/package.json` exports (`./unstable/arbitrary`)
- `node_modules/@effect/vitest/dist/index.d.ts` (`prop`)

## Deliverables

- `schema.ts` + tests

## Instructions

1. `effect/unstable/arbitrary` is Effect's own Arbitrary (`sampleEffect`), **not** fast-check (review I13). Write a small adapter that turns it into a fast-check arbitrary (or sample K values per seed), and document it.

## Acceptance criteria

- [ ] tests pass; a schema-validated corpus function shows `ASSUMED → validated` in the report
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `unstable` Effect APIs can move (Effect 4 RC). Pin and wrap them.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
