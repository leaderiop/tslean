---
id: T-P6-282
title: "The heavy-run queue starts a run while the machine waits for its swap: tests fail on their time limits"
phase: P6
lane: process
status: in-progress
owner: wf187-impl-T-P6-282
claimed_at: 2026-12-26T04:58Z
size: S
priority: normal
depends_on: []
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
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-282 — the queue reads the memory pressure

> **Filed 2026-12-26 by the orchestrator**, from a red full check of `main` (af8113fb4, 05:17) that no merged task caused.

## Goal
A heavy run starts only when the machine can give it memory at the speed of memory.

## Why
18 tests in 9 files failed, most on their time limits: one of 1.5 to 7.6 s in the 8 full checks before took 65 s, one of 82 to 198 s took 836 s. All pass when they are run again. During the run that followed, `/proc/pressure/memory` said `full avg300=20.52` (no process could go on for a fifth of the time, waiting for memory), with 42 GiB in the swap and a load of 104 to 131. `MemAvailable` was 30 GiB, so the guard of 24 GiB for a full check let it pass, and the guard of a quarter idle processor let it pass too.

The machine is shared with other projects and another user, whose processes are not ours to stop.

## Read first
- `scripts/lib/check-slots.mjs`: `MIN_START_IDLE`, `START_MEMORY`, `memoryMeter`, `MEMORY_WAIT_MS`; `scripts/check-steps/README.md`, the measurements of T-P6-136
- PROTOCOL §14

## Instructions
1. Measure first: the pressure during green and red runs (the logs of the sentinel give the times). Choose the bound from the numbers.
2. A run waits while the pressure is above the bound, for at most the wait the memory guard has, and `--status` says so. Where the file cannot be read, nothing changes.
3. This guard reads the start only. Look at what happens when the pressure rises during a full check, and say whether a suite may still start beside it.
4. It must not slow a machine that has room: compare the waits of one day before and after.

## Acceptance criteria
- [ ] `npx vitest run tests/check-slots.test.ts tests/heavy-queue.test.ts tests/check-plan.test.ts` → exit 0, the new rows red before the fix
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Longer limits for single tests.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
