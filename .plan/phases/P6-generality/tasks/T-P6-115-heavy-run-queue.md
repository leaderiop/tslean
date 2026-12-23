---
id: T-P6-115
title: "Heavy commands of all agents go through one machine-wide queue, and the merge train goes first"
phase: P6
lane: process
status: in-progress
owner: wf138-impl-T-P6-115
claimed_at: 2026-12-23T18:36Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/run-check.mjs"
  - "scripts/check-steps/README.md"
  - "vitest.config.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/check-slots.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-115 — Heavy commands of all agents go through one machine-wide queue, and the merge train goes first

> **Filed 2026-12-23 by the orchestrator** after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
Full checks and whole package suites start only when the machine has room for them, and a running full check is not slowed by suites started after it.

## Why
Measured from the agent logs of waves wf132 to wf136 (87 agents, 57.0 agent-hours; each call is counted once, by its main command): full checks 14.2 h, targeted tests 9.4 h, whole package suites 8.9 h, waits for load 6.4 h, other waits 6.8 h, thinking and writing 4.4 h.

The §14 load guard is read once, before a run starts. On 2026-12-23 the check of wf136-train-4 started at a load of 22; the load was 66 ten minutes later and 209 at 19:00. After 50 minutes it was still running, with at least 13 unexpected test failures. The 1-minute load also reacts late, so waiting agents start together.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-TRK-02.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- `scripts/lib/check-slots.mjs` (the machine-wide slot of the full check: extend it, do not write a second mechanism), `vitest.config.ts` (`unitWorkers`, `spawnWorkers`)
- PROTOCOL §7, §9, §9.1, §14; `tests/check-plan.test.ts` (it parses PROTOCOL)

## Instructions
1. `node scripts/heavy.mjs --kind full|suite [--train] -- <command>` waits for a slot, runs the command, passes its exit code on and frees the slot. Slots are counted across worktrees, in a directory outside them.
2. While a `full` run is live, at most one `suite` run is admitted; without one, at most three. `--train` goes to the head of the queue. Choose other numbers if a measurement supports them, and record it.
3. A slot whose process is dead is freed. The load of other users still counts: no start above 24.
4. A full check runs vitest with 4 to 6 workers on a machine of 32 cores (`unitWorkers` is capped at 6). Measure an otherwise quiet full check with 4, 8, 12 and 16 workers (wall time, peak memory, failures) and give an admitted full check the best number; memory is 62 GB, shared with other users. Cap the vitest workers of an admitted run by its share of the cores (`TSL_TEST_WORKERS` or the existing knob of `vitest.config.ts`).
5. Amend PROTOCOL §7, §9 and §14: agents start these commands through the queue. Targeted tests stay outside it.

## Acceptance criteria
- [ ] `npx vitest run tests/heavy-queue.test.ts` → exit 0: the limits, train first, a dead holder, exit code and signal passed on
- [ ] `npx vitest run tests/check-plan.test.ts` → exit 0
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- Never stop or renice a process of another user.
- A killed agent must not leave the queue blocked.

## Out of scope
- The Stryker runner.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
