---
id: T-M0-16
title: "Re-trigger the DoD planned gates for the new packages"
phase: M0
lane: process
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T06:41:28Z
size: S
priority: normal
depends_on: [T-M0-13]
human_gate: null
touches:
  - "spec/process/definitions-of-done.md"
  - "spec/scripts/check-dod-table.mjs"
  - "scripts/check-steps/11-dod-table.mjs"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-114
---

# T-M0-16 — Re-trigger the DoD planned gates for the new packages

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-13](T-M0-13-check-steps.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md), [T-P2-16](../../P2-translator/tasks/T-P2-16-mutation-gate.md)

## Goal

The DoD 'Planned gates' that the new packages trigger have explicit new triggers or implementations: `check-dod-table` (DoD table ↔ executed steps) is implemented now; `stryker` mutation ≥ 80 is scheduled as T-P2-16; `check-api-surface` is scheduled for P7; new gate rows are numbered from 14 upward (CC-P7).

## Why

Review I6: the DoD says these gates are added 'when the artifact they protect exists'. The packages are that artifact, so leaving them silent would be a described-but-unexecuted gate.

## Read first

- `spec/process/definitions-of-done.md` › Planned gates
- `.harness/10-cross-cutting/change-control.md` CC-P7

## Deliverables

- `spec/scripts/check-dod-table.mjs` + step `11-dod-table.mjs`
- the DoD planned-gates table updated + CCR row

## Instructions

1. `check-dod-table`: every DoD merge-gate row names a command that run-check executes (legacy chain or a step module), and every step module has a DoD row.

## Acceptance criteria

- [ ] `node spec/scripts/check-dod-table.mjs` exits 0
- [ ] `pnpm check` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- Stryker itself (T-P2-16)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
