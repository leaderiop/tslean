---
id: T-P6-193
title: "Four test files fail again and again under load"
phase: P6
lane: process
status: claimed
owner: wf166-impl-T-P6-193
claimed_at: 2026-12-25T06:07Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/scale-sweep.test.ts"
  - "tests/heavy-queue.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-193 — Four test files fail again and again under load

> **Filed 2026-12-25 by wf160-rev-T-TRK-EXIT** under PROTOCOL §7 (*Load flakes*): the full check of T-TRK-EXIT marked two of these files `file a task for it`, and the history file shows two more at the limit of 3 in 14 days.

## Goal
A test of these files fails only when the code is wrong, not when the machine is busy; or the file's record says why that cannot be had.

## Why
- `~/.local/state/tsl-check-slots/load-flakes.jsonl`, read on 2026-12-25: `scale-sweep.test.ts` 6 load flakes, `heavy-queue.test.ts` 6, `drt-gate.test.ts` 4, `tsrunner.test.ts` 3. Each passed alone.
- Every one costs a re-run in a full check, and more than 6 failing files make the check red. A rare real bug would look the same.
- Seen on `f1a2083da`, at loads of 58 to 86:
  - `scale-sweep.test.ts:287`, "20000 functions, each calling the previous one, are all extracted and walked": 153203 ms against a budget of 150000. The other two flakes of the file are also time limits.
  - `heavy-queue.test.ts`, "a busy processor with a low load average", "enough of both does not end the pause after the previous start" and "memory that cannot be read": the guard was given 500 ms to 1 s, and it ended with the plain "no check slot became free" before its window was filled, so the expected reason was missing.
- `drt-gate.test.ts` ("a request that never answers is div?", three times) and `tsrunner.test.ts` (the settle tests) are not analysed here.

## Read first
- PROTOCOL §7, *Load flakes*; `scripts/lib/load-flakes.mjs`; the history file above.

## Instructions
1. For each file, find from the history and the test which clock the failing assertion depends on.
2. Prefer a measure that load does not change: a count of steps, a ratio of two runs of the same process, CPU time, an injected clock. Raise a limit only where nothing else works, and say in the test what the limit still catches.
3. Do not skip a test, and do not add a retry.

## Acceptance criteria
- [ ] For each changed test, the defect it guards against, planted by hand, still makes it fail; the handoff lists each as `mutation → killing test`
- [ ] The four files pass at a 1-minute load above 40, five runs each, with the load recorded
- [ ] `node scripts/check-plan.mjs` → exit 0
- [ ] `pnpm check` exits 0

## Pitfalls
- A rare failure can be a real race in the runner or in the queue. Rule that out before calling it load.

## Out of scope
- The rules of `load-flakes.mjs`, and the limits of the heavy-run queue.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
