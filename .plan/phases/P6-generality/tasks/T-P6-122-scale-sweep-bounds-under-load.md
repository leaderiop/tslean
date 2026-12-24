---
id: T-P6-122
title: "scale-sweep's linearity bounds hold on a shared machine, and still fail a lowering that is not linear"
phase: P6
lane: process
status: in-progress
owner: wf141-impl-T-P6-122
claimed_at: 2026-12-24T12:03Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/scale-sweep.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-122 — scale-sweep's linearity bounds hold on a shared machine, and still fail a lowering that is not linear

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by wf138-rev-T-P6-115, from the full check of T-P6-115.

## Goal
The two `extractScales` cases of `packages/front/test/scale-sweep.test.ts` pass on unchanged front code at the loads this machine has, and still fail the regressions they guard.

## Why
The cases compare wall times: growth from n/4 to n (bound 5), and the extraction against a checker pass (`CHECKER_MULTIPLE`: 6 for literals, 4 for interfaces). Measured on 2026-12-23 and 24, with `packages/` of `main` afb2d5305:

| Run | Failed |
|---|---|
| The file alone, worktree of T-P6-115 | 4 of 17 |
| The file alone, `main` afb2d5305 and c45549718 | 0 of 16 |
| `-t "10,000 interfaces"` alone, the three trees | 0 of 15 |
| `packages/front`, 4 vitest workers (the setting of `main`) | 2 of 2 |
| `packages/front`, 8 vitest workers | 0 of 2 |
| Full check of T-P6-115, 8 workers | 1 of 1 |

`packages/` was byte-identical in the T-P6-115 worktree and `main` afb2d5305, so the failures on one side only are not explained by the code; the difference between the trees may be chance. The first failure alone began at a load of 9.3.

- Failing values: growth 5.04, 5.19 and 5.59 (bound 5); host 6.31 and 7.86 (bound 6, literals) and 4.12 (bound 4, interfaces). One failure of the file alone was not recorded.
- Passing values at a load below 20: growth mostly 3.6 to 4.9, host for literals 4.3 to 5.95. The margin is small.
- The second measurement does not remove a slow period that covers both.

One such failure turns a full check red and costs its task another one.

## Read first
- The comments of `extractScales`, `checkerPass` and `CHECKER_MULTIPLE`; T-P2-137 and T-P4-23 (why the bounds are quotients)

## Instructions
1. Prefer a measure that other processes do not change much, for example a count of the work done, or CPU time. Note that the checker runs in another process.
2. Do not only raise the bounds: show first that the regressions of T-CHK-45, T-P2-137 and T-P4-23 still fail.

## Acceptance criteria
- [ ] The file alone: 50 runs, 0 failures, with the loads recorded
- [ ] `packages/front` through the heavy-run queue, or as PROTOCOL §7 says at that time → exit 0
- [ ] Hand-applied mutants: a checkpoint that copies the mapper's tables, a walk of every declaration per literal, and a constant-factor slowdown, each killed
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- The test titles are ids in `scripts/test-time-budgets.json`.

## Out of scope
- Other timed tests.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
