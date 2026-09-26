---
id: T-P5-03c
title: "DRT support for Effect functions"
phase: P5
lane: adapters
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P5-02, T-P4-05]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/test/effect.test.ts"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
---

# T-P5-03c — DRT support for Effect functions

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-02](T-P5-02-effect-adapter-front.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

The DRT TS runner executes Effect-returning functions with `Effect.runSyncExit`, supplying the port implementations from the fixture's Layer (or generated stubs), and encodes `Exit` as ok / fail(E) / defect.

## Why

The DRT gate must cover the Effect corpus (review I8).

## Read first

- `packages/drt/src/tsrunner.ts`

## Deliverables

- the runner support + tests

## Instructions

1. —

## Acceptance criteria

- [ ] `pnpm ts-lean drt --profile pr` stays green including Effect functions
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
