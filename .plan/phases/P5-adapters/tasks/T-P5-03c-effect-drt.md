---
id: T-P5-03c
title: "DRT support for Effect functions"
phase: P5
lane: adapters
status: in-progress
owner: wf9-impl-T-P5-03c
claimed_at: 2026-11-30T04:07:56Z
size: M
priority: normal
depends_on: [T-P5-02, T-P4-05, T-RUN-01]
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

> **Status:** `in-progress` · **Size:** M · **Lane:** adapters · **Priority:** normal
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

### 2026-10-05T03:00Z · impl-trk-01 · todo → todo
- Did: appended `T-RUN-01` to `depends_on` (cross-root edge, D-01 §3 "Phase-exit edges"; delivered by T-TRK-01): the Effect DRT adapter runs through the one real-TS runner (D-10 §12 maps D-06 RUN-01 onto T-RUN-01). Plan-maintenance edit, not a claim; no other change.
- Acceptance: `node scripts/check-plan.mjs` → exit 0 (no cycle, every edge resolves across roots)
- Deviations: none
- Open: none
- Next: this task is not eligible until the new dependencies are `done`.
