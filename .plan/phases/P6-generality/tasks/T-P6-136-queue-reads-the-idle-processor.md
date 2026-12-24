---
id: T-P6-136
title: "The heavy-run queue starts a run when the processor has room, instead of reading the load average"
phase: P6
lane: process
status: in-progress
owner: wf144-impl-T-P6-136
claimed_at: 2026-12-24T16:42Z
size: S
priority: critical-path
depends_on: [T-P6-115]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/check-steps/README.md"
  - "tests/heavy-queue.test.ts"
  - "tests/check-slots.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-136 — The heavy-run queue starts a run when the processor has room

> **Filed 2026-12-24 by the orchestrator** under the owner's instruction to make development as fast as possible.

## Goal
A queued suite or full check starts as soon as the processor has room for it, and still waits when the processor is really busy.

## Why
- The guard refuses a start while the 1-minute load average is above 24. The load average is a poor measure here: many short threads (tsgolint, the TypeScript server, Lean) raise it far above the cores in use.
- Measured on 2026-12-24 at 17:15 on the 32 cores, over 30 s: load average 34 to 40 and, in the same samples, 13 %, 59 %, 62 %, 48 %, 37 % and 44 % of the processor idle; `/proc/pressure/cpu` `some avg60` between 11.6 and 14.3. Two suites and a full check waited meanwhile.
- 72 % of the agent time of that day was waiting for test runs (D-29).

## Instructions
1. Judge the start by the processor time that was idle over a recent window (two readings of `/proc/stat`, taken by the waiting process itself), for example at least a quarter of the cores idle over the last 20 to 30 s. Choose the bound and the window from measurements and record them. Fall back to the load average where `/proc/stat` cannot be read.
2. Keep what protects the machine: the slot limits, the pause of 60 s after another start, the order of the queue, `--train`. Consider whether 60 s is still needed at that length.
3. `--status` prints the measure the guard uses. Keep a knob, and keep `TSL_HEAVY_MAX_LOAD` working for whoever sets it.
4. Update PROTOCOL §14 (the heavy-run queue only) and the README. The load guard for claims and the 16-agent cap stay as they are.

## Acceptance criteria
- [ ] `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts` → exit 0, with rows for: a high load average with an idle processor (starts), a busy processor with a low load average (waits), an unreadable `/proc/stat` (falls back)
- [ ] Hand-applied mutants of the new guard, each killed
- [ ] Shown once for real: at a load average above 24 with the processor partly idle, a queued suite starts, with the readings in the handoff
- [ ] `node scripts/check-plan.mjs` and `npx vitest run tests/check-plan.test.ts` → exit 0
- [ ] `pnpm check` exits 0: the sentinel's (PROTOCOL §9.2)

## Out of scope
- The bound of 24 in `scripts/lib/load-flakes.mjs`, which decides what a load flake is.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
