---
id: T-P6-282
title: "The heavy-run queue starts a run while the machine waits for its swap: tests fail on their time limits"
phase: P6
lane: process
status: done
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
- [x] `npx vitest run tests/check-slots.test.ts tests/heavy-queue.test.ts tests/check-plan.test.ts` → exit 0, the new rows red before the fix
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Longer limits for single tests.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T06:49Z · wf187-impl-T-P6-282 · in-progress → review
- Did: no run of the queue starts while more than 10 % of the last minute was lost to waits for memory (`full avg60` of `/proc/pressure/memory`; `MAX_START_PRESSURE`, `readMemoryPressure` in `scripts/lib/check-slots.mjs`). It shares the 15 min of the memory guard. `--status`, the ticket, the start line and the slot record show the reading; a file that cannot be read changes nothing. Slot files keep their format. README and PROTOCOL §14 updated.
- Instruction 1, measured read-only (105 min, 1,238 readings, two full checks of the sentinel; none started for it): a green check at 5.5 % mean pressure in its vitest phase had its test files at 1.3 times their fastest time, one at 9.5 % at 1.9 times, the red af8113fb4 at 2.1 times. Per file: 1.6 times at 5 to 10 %, 2.1 times at 10 to 15 %. Table and method in the README.
- Instruction 3: the pressure was above 10 % in 39 % of the readings with a live full check. A suite does not start beside it then (row `a suite does not start beside a live full check while the pressure is high`), for at most the 15 min. The full check itself is not paused.
- Instruction 4: replayed over the recording, a run waits in 38 % of the cases, 43 s in the mean, 8 min at most; none reached the 15 min. A machine with room waits no longer than before (no window of its own). Waits before: median 22 s, mean 259 s on 2026-12-25.
- Acceptance:
  - `npx vitest run tests/check-slots.test.ts tests/heavy-queue.test.ts tests/check-plan.test.ts` → exit 0, 349 passed; then one row added, `npx vitest run tests/heavy-queue.test.ts` → exit 0, 81 passed. Before the fix: exit 1, 13 failed (11 of the new rows, 2 changed `--status` rows). `tests/check-plan.test.ts` before the PROTOCOL edit → exit 0, 255 passed
  - `npx vitest run tests/suite-record.test.ts` → exit 0, 68 passed · `npx vitest run tests/run-check-known-failures.test.ts tests/load-flakes.test.ts` → exit 0, 69 passed
  - `pnpm typecheck:packages` · `node scripts/check-front-hygiene.mjs` · `node scripts/check-plan.mjs` · `node scripts/check-plan.mjs --touches-diff T-P6-282` → exit 0 each · `node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 13-idiom-freeze 70-front-hygiene` → exit 3 (its pass)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2), not run
- Generators: none reads a changed file. No §8.1 hub. baseline-only: not applicable (no full check).
- Mutations (hand-applied, all 24 killed; every test is in `tests/heavy-queue.test.ts`):
  - never read; `lack` always empty; only the first lack named → `an idle processor, enough memory and a machine that waits for its swap …`, `little memory and pressure share one longest wait …`
  - the bound exclusive, for the pressure and for the amount → `a run starts at the bound`, `enough of both …`
  - unreadable pressure counts as 0 (guard and reader); pressure dropped when the amount cannot be read → `enough of both …`, `reads the share of the last minute …`, `memory that cannot be read does not lift the pressure`
  - `some` for `full`; `avg10`, `avg300` for `avg60`; per cent for a share → `reads the share of the last minute …`
  - two lacks needed; no end of the wait for pressure; no wait for pressure; its time not counted; the lack not in the readings → `memory that never comes back …`, `a pressure that does not end …`, `an idle processor, enough memory …`
  - no default reader → `without a reader of its own …`
  - `heavy.mjs`: no bound; no bound for a suite; its reader not passed; the bound printed as a share; no text for an unreadable file; `TSL_HEAVY_PRESSURE` read for the shared queue → `a full | suite waits while …`, `the pressure file cannot be changed for the shared queue`
- Deviations: (1) new claim, although the prompt speaks of a change request. (2) The waits of a day after the change do not exist yet; the replay stands in for them. (3) No recording of the pressure exists from before 05:59, so the red runs have only the `full avg300` of 20.5 % that the task cites (during 25f579eb6).
- Limits: the guard reads the start only. The pressure of the last minute says little about the next 20, so it keeps a run out of a storm that is there and not out of a later one; whether it would have held back the two red runs is not known. Copies of `heavy.mjs` in branches from before this merge do not have the condition.
- Open: none. / Next: review.

### 2026-12-26T07:29Z · wf187-rev-T-P6-282 · review → done
- Verdict: approved. The diff stays inside `touches`, no tracker changed; instructions 1 to 4 are answered. Deviations accepted: (1) is about the prompt only; (2) and (3) are true limits, and the README says so.
- Evidence recomputed from the recording (1,238 readings): 466 above 10 %, 207 of them with 24 GiB or more and 388 with 16 GiB or more; 39 % of the readings with a live full check above it; replay 38 % of the starts wait, 43 s in the mean, 470 s at most. Slowdown with the five green checks of 2026-12-25 23:28 to 2026-12-26 01:50 as the base (not necessarily the README's five): 8b17e7091 1.4, 75f69f2ea 1.9, af8113fb4 2.3; the same order and size as in the README. `--status` read against the shared queue printed 8.3 % during a live full check.
- Reviewer mutations, 14: 7 killed by the rows as handed off, 6 by the reviewer's rows below, one equivalent (the `full` pattern without its line anchor: no other line of the kernel's file has the word).
- Rows added by the reviewer (§9.2 rule 2), each red under its mutant:
  - `a run starts at the bound, which is a tenth of the minute`: `MAX_START_PRESSURE` 0.2 or 10
  - `little memory and pressure that both do not end …`: the time in which both lack is not counted, so the run never starts
  - `a wait for the pressure that is used up does not lift the other conditions`: a busy processor, or the pause after a start, ignored once a pressure is read
  - `reads the pressure of the memory where no file is named`: the default file is `/proc/pressure/io`
- Pre-merge gate on the tree rebased onto 955485ccc: `npx vitest run tests/check-slots.test.ts tests/heavy-queue.test.ts tests/check-plan.test.ts tests/suite-record.test.ts tests/load-flakes.test.ts tests/run-check-known-failures.test.ts` → exit 0, 490 passed · source guards → exit 0, 267 passed · the eight files the wave names → exit 0, 312 passed · `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `--touches-diff T-P6-282` → exit 0 each · static steps of §9.2 rule 3 → exit 3 (its pass). No package is touched, so no package suite. R4: no regenerated artifact.
- `pnpm check` exits 0: deferred to the sentinel (§9.2). baseline-only: not applicable.
