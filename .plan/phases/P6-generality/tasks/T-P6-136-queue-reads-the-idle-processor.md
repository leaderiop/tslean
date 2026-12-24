---
id: T-P6-136
title: "The heavy-run queue starts a run when the processor has room, instead of reading the load average"
phase: P6
lane: process
status: done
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
- [x] `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts` → exit 0, with rows for: a high load average with an idle processor (starts), a busy processor with a low load average (waits), an unreadable `/proc/stat` (falls back)
- [x] Hand-applied mutants of the new guard, each killed
- [x] Shown once for real: at a load average above 24 with the processor partly idle, a queued suite starts, with the readings in the handoff
- [x] `node scripts/check-plan.mjs` and `npx vitest run tests/check-plan.test.ts` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The bound of 24 in `scripts/lib/load-flakes.mjs`, which decides what a load flake is.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T17:07Z · wf144-impl-T-P6-136 · in-progress → review
- Did: `scripts/lib/check-slots.mjs`: `readCpuTimes`, `idleShare`, `idleMeter`; `acquireSlot` takes `minIdle`, `idleWindowMs`, `readCpu` and falls back to the load average where the processor times cannot be read; the slot reports `measure`. `scripts/heavy.mjs`: the idle guard by default, the measure in the start line and in `--status`, the knobs `TSL_HEAVY_MIN_IDLE` and `TSL_HEAVY_IDLE_WINDOW_MS`; `TSL_HEAVY_MAX_LOAD`, when set, replaces the idle guard. README and PROTOCOL §14 (the queue bullet, and the parenthesis of the claim guard that said the queue applies it).
- Bounds: a quarter of the processor idle over 20 s; 40 s after another start (60 s under the load fallback). Slot limits, order and `--train` are unchanged. Basis: 1200 readings in 20 min (load 22.3 to 88.9): load above 24 in 97 % of them, and in half of those at least a quarter idle; answer changes at 5/20/30 s windows 66/32/24; mean error against the next 60 s 0.132/0.116/0.113. Three queued `packages/front` suites reached full use (5 to 7 cores) 7 to 12 s after their start: 12 + 20 + 3 s between readings = 35 s, so 40 s.
- Acceptance:
  - `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts tests/suite-record.test.ts tests/load-flakes.test.ts tests/run-check-known-failures.test.ts tests/check-plan.test.ts` exit 0, 6 files, 452 tests. The three asked rows are in "the idle guard (T-P6-136)".
  - Real start, live queue, this branch's `heavy.mjs`: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/tsir` exit 0, 40 files, 2134 tests. Start line: `slot-suite-1 after 1430 s (27.5 % of the processor was idle over the last 21 s), load 50.2, 4 vitest workers`. The 1430 s were spent behind runs of the old code; for minutes nothing ran at all, with 43 % idle at load 27.2.
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-136` exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Tree: f023107804a1d186bac3ca4004cb858bc26e95d0 (before this entry); base 2bdb3d2af711ee2ee540ba03a0d1c34a5ba3377f
- Baseline-only: not applicable, no full check run (§9.2)
- Probes: 30 mutants applied by hand with `npx vitest run tests/heavy-queue.test.ts -t guard`; 28 killed at first, 2 survivors (the "measuring" refusal, `TSL_HEAVY_MIN_IDLE` ignored) got rows and are now killed. Killing test, all in "the idle guard" unless named:
  - bound removed; "measuring" refusal removed → "a busy processor with a low load average"
  - bound `<` to `<=` → "a run starts at the bound"
  - load guard applied beside the idle one; window not required; measure not returned → "a high load average with an idle processor"
  - fallback removed, its given and its default bound dropped; unreadable file throws; pauses swapped (both ways) or dropped → "processor times that cannot be read"
  - reading only when next → "a run measures while others are ahead of it"
  - malformed, short or non-number line accepted (3); iowait busy; guest counted; zero time between readings → "reads the first line of /proc/stat"
  - old readings kept after a failure; never forgotten → "the meter forgets"
  - `TSL_HEAVY_MAX_LOAD` ignored; no idle guard; min-idle knob ignored; window knob ignored; `--status` ignores the load limit; bound 0.25 to 0.1; window 20 to 5 s → "heavy.mjs uses it"
  - knobs read for the shared queue → "the load guard > the guard cannot be changed for the shared queue"
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry; the README holds the measurements
- Deviations: 1. The demonstration ran on the first commit; `heavy.mjs` and `check-slots.mjs` have not changed since. It left no green record because the README was being edited.
- Open: a run that finds an empty queue now waits one window (about 20 s). Runs already waiting, and branches with the old `heavy.mjs`, keep the load guard, and a run at the head of the queue holds back the ones behind it: the full gain comes when those are gone.
- Next: reviewer: §9.2 gate; no package is touched, so there is no package suite.

### 2026-12-24T17:25Z · wf144-rev-T-P6-136 (reviewer) · review → done
- Verdict: approved; merged on the pre-merge gate (§9.2), `pnpm check` deferred to the sentinel. `baseline-only`: not applicable, no full check run.
- Diff: matches the deliverables, 6 paths, all inside the touches on `main` (`--touches-diff` exit 0); no tracker edit. Deviation 1 accepted: I repeated the demonstration, see below.
- Tree of the gate: ee5055adf8fabbef60f12ea504058453bf619a44 on 1a6d4e1d9 (before this entry)
- Acceptance, re-run:
  - `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts` exit 0, 60 tests before my rows, 61 with them
  - `npx vitest run tests/check-plan.test.ts` exit 0, 255 tests; `node scripts/check-plan.mjs` exit 0
  - Real start with the shipped bounds (private `TSL_SLOT_DIR`, no other knob): `node scripts/heavy.mjs --kind suite -- true` started after 22 s with 28.2 % idle at load 34.1. On the live queue `--status` read 74.5 % idle at load 57.3 while four runs waited.
- Mutants, 15 of my own on `-t guard`: 11 killed, 4 survived, all in `heavy.mjs`:
  - default pause 0, default pause 60 s → killed by the new row "heavy.mjs leaves the pause of its guard"
  - `TSL_HEAVY_MAX_LOAD=0` read as unset → killed by a new line in "heavy.mjs uses it"
  - `TSL_HEAVY_SETTLE_MS` ignored → no new row: the rows of "limits and order" kill it when the whole file runs (3 fail)
- Changed by me, tests only: the two additions above; "a high load average with an idle processor" no longer needs a window under 0.5 s; "the next run waits until the previous start shows in the load" (a T-P6-115 row) waits against a pause of 60 s instead of 1 s, and still fails without the pause.
- Flake: that last row failed once, before the change, in a run of 4 test files with the 1-minute load between 26 and 57 (its 1 s pause had passed before the second run looked). The whole file passed afterwards at load 47.4.
- Solo runs: reviewer sampled 50 (policy 2026-11-30) of `-t "idle guard"`, 8 at a time at load 50 to 57: 50 passed
- Pre-merge gate on the rebased tree: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs` exit 0; check-steps 10, 11, 67 and 70 exit 0, run as modules; 15 test files (the queue's, its neighbours and the 8 the wave names) exit 0, 774 tests. No package is touched, so no package suite. R4: no regenerated artifact listed.
- Note, not a finding: the headers of `scripts/lib/load-flakes.mjs` and `scripts/run-check.mjs` still call 24 "the start guard of the heavy-run queue". It is now the claim guard and the fallback. Both files are outside the touches.
