---
id: T-P4-04
title: "TS runner: call the real module, capture results and post-state"
phase: P4
lane: drt
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T06:07:02Z
size: M
priority: normal
depends_on: [T-P4-01]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/tsrunner.test.ts"
kpis: []
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-04 — TS runner: call the real module, capture results and post-state

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-01](T-P4-01-value-encoding.md)
> **Unblocks:** [T-P4-05](T-P4-05-drt-gate.md), [T-PS-04](../../PS-smt/tasks/T-PS-04-smt-replay.md)

## Goal

`runTs(modulePath, exportName, args)` imports the **real** TS module (Node type stripping), calls the export, and returns `{ok: value}` or `{throw: value}` plus the post-state of arguments the callee may mutate (for backward-function comparison), all encoded as tsl-value.

## Why

DRT must compare against the code users ship, never against a model of it.

## Read first

- `@ts-lean/tsir` value encoder
- how `tests/differential/*.test.ts` import real qadi modules (precedent)

## Deliverables

- `tsrunner.ts` + tests (a throwing function, a mutating owned-param function, a function returning −0)

## Instructions

1. Run in a worker thread per module, with a per-call timeout.

## Acceptance criteria

- [ ] `pnpm vitest run packages/drt/test/tsrunner.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Module-level state in the user module persists across calls. Document it; the corpus shouldn't rely on it (flag it as an assumption).

## Out of scope

- Effect functions (P5 adds `Effect.runSyncExit` handling)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
