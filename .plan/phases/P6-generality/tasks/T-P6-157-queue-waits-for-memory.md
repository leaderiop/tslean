---
id: T-P6-157
title: "The heavy-run queue starts a run only when the machine has memory for it"
phase: P6
lane: process
status: done
owner: wf149-impl-T-P6-157
claimed_at: 2026-12-24T22:08:15Z
size: S
priority: critical-path
depends_on: [T-P6-136]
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

# T-P6-157 — The heavy-run queue starts a run only when the machine has memory for it

> **Filed 2026-12-24 by the orchestrator** after the first red run of the sentinel (PROTOCOL §9.2).

## Goal
A queued suite or full check waits while the machine is short of memory, and starts as soon as the memory is there.

## Why
- The guard of T-P6-136 reads the idle processor time only. A machine that swaps can look idle.
- The sentinel run of c58e08d8c on 2026-12-24 (red at 23:01) had 9 failing files outside the baseline, nearly all test timeouts. The same 9 files passed on the same commit at 23:04: 1,227 tests, exit 0, 6 vitest workers, load 25 to 38. Its vitest step took 2,555 s, against 1,086 s in the timed check of 5b7aa6c3c the same day.
- During that run the load average reached at least 76. Just after it, 35 GB of the 56 GB of swap were in use. Between 22:19 and 22:55 the kernel killed ten type-checker processes of another user of the machine, each at the 8 GB limit of its own memory cgroup. The machine has 62 GB.
- That memory was the cause is likely, not proven: the red run recorded no memory readings.

## Instructions
1. Add a memory condition beside the processor condition. Candidates: `MemAvailable` of `/proc/meminfo` against what a run of that kind needs, and `/proc/pressure/memory` (`some avg10`, `avg60`). Swap in use is no measure by itself: pages swapped out hours ago stay there. Measure the peak memory of one full check and of the `packages/front` and `packages/translate` suites first, and choose the bound from that.
2. A condition that cannot be read does not block a start.
3. Keep the slot limits, the pause after a start, the order and `--train`. A run must not wait for ever because of memory that never comes back: say in the README what happens then.
4. `--status` prints the memory reading beside the processor reading, and the reason why the head of the queue waits. The slot record of a full check keeps both readings at its start, so a red run can be judged later.
5. Update PROTOCOL §14 (the heavy-run queue only) and the README.

## Acceptance criteria
- [x] `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts` → exit 0, with rows for: an idle processor and little memory (waits), enough of both (starts), unreadable memory files (starts on the processor alone)
- [x] Hand-applied mutants of the new condition, each killed
- [x] The measured peaks and the chosen bound are in the README
- [x] `node scripts/check-plan.mjs` and `npx vitest run tests/check-plan.test.ts` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The rules of `scripts/lib/load-flakes.mjs`, its limit of 6 files included.
- Processes of other users.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T22:47Z · wf149-impl-T-P6-157 · in-progress → review
- Did: a queued run also waits until 24 GiB (full check) or 16 GiB (suite) were available over the last 20 s: the lowest `MemAvailable` of the window (`START_MEMORY`, `readAvailableMemory`, `memoryMeter` in `scripts/lib/check-slots.mjs`). Unreadable memory blocks nothing. A run that only memory holds back starts after 15 min (`MEMORY_WAIT_MS`), and its start line says so. Limits, order, pause and `--train` are unchanged.
- `--status` prints the memory reading and both bounds beside the processor reading, and why the head of the queue waits: no place, or the reason the waiting run wrote into its own ticket. The owner record of a slot keeps both readings (`measure`). The slot directory goes away with the run, so what remains for a red run is the start line in its log, which has the same readings.
- Bounds: measured read-only on live runs (40 min, 445 readings; none started for it). `packages/front` 4.2 GiB, `packages/translate` 4.2 GiB, the sentinel's green full check of 7fb75be36 15.4 GiB; T-P6-115 had 20.2 GiB for the full check. Reasons in the README, also why memory pressure is no condition.
- Acceptance:
  - `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts tests/check-plan.test.ts tests/suite-record.test.ts --maxWorkers=4` → exit 0, 397 passed
  - `node scripts/check-plan.mjs` → exit 0 · `pnpm typecheck:packages` → exit 0 · `node scripts/check-front-hygiene.mjs` → exit 0 · `node scripts/check-plan.mjs --touches-diff T-P6-157` → exit 0
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Generators and check-steps: none reads a changed file. No §8.1 hub.
- Mutations (hand-applied, all 23 killed; every test is in `tests/heavy-queue.test.ts`):
  - unreadable memory blocks → `beside a live full check one suite runs …`; an unreadable file reads as 0 → `memory that cannot be read: the processor alone decides`
  - the condition removed; readings never forgotten → `an idle processor and little memory …`
  - the bound exclusive; no `measure` in the owner record → `enough of both …`
  - memory read only when next; highest reading instead of lowest → `a run reads the memory while others are ahead of it …`
  - no end of the wait; the clock restarts at every poll; the clock also runs while the processor holds the run back; the lifted wait not in the readings → `memory that never comes back …`
  - the window edge; a failed reading keeps the old ones → `the meter gives the lowest reading …`
  - a stale reason stays; no reason in the ticket; a full check gets the bound of a suite; no memory bound from `heavy.mjs`; `--status` without memory → `each kind waits for its own memory …`
  - no reason for a full queue; every waiter gets the reason of the head → `beside a live full check one suite runs …`
  - `TSL_HEAVY_MEMINFO` read for the shared queue → `the memory file cannot be changed for the shared queue`; the wait knob ignored → `starts after the longest wait …`
- Limits: the bounds are fixed numbers, so memory that somebody outside the queue takes after the start is not foreseen. In the recording it fell to 4.4 GiB while the slots held 11.5 GiB. Copies of `heavy.mjs` in branches from before this merge do not have the condition.
- Open: none. / Next: review.

### 2026-12-24T23:00Z · wf149-rev-T-P6-157 · review → in-progress (changes requested)
- [x] **F1 (code, `acquireSlot` in `scripts/lib/check-slots.mjs`).** The 15 min do not count the time in which memory alone holds the run back. `shortSince` is set at the first such poll and never moves, so later time behind a busy processor, behind a train or with enough memory counts too. The run then starts with little memory after a memory wait of seconds, and its start line still says "after a wait of 15 min". This contradicts the Goal, §14 and the README ("a run that only memory holds back"), and the test title "only the time in which memory alone holds the run back counts for the longest wait", which covers only a processor that is busy first. It also voids the README's reason for 15 min: a train that passed may still hold its memory. Sentinel runs have waited up to 33 min in the queue, so this is an ordinary case.
  - Reproduced with `memoryWaitMs: 2000`, 2 GiB free, 10 needed: (A) short for about 0.4 s, processor busy for 3 s, idle again → started after 34 ms; (B) the same with a train that held the queue for 3 s → 10 ms; (C) the same as A with 50 GiB free during the busy time → 22 ms. Expected: about 1.6 s more in each case.
  - Suggested fix: add up only the time between consecutive polls that memory alone held back. Do not restart the sum when the processor gets busy: the idle share crosses the bound often, and the wait might never end. Add rows for A and B; each must fail on today's code.
- [x] **F2 (test row).** Surviving mutant: the pause after a start is ignored when memory can be read (`if (free === null && Math.abs(Date.now() - last) < settleMs)`). That is every real run. Add a row with enough memory and a live run that has just started.
- Optional: the mutant that leaves `waitsFor` in the owner record at the admission also survives; nothing prints it for a slot.
- Deviations: 1 (new claim), 2 (private queue in the tests) and 3 (`TSL_HEAVY_MAX_LOAD` replaces the whole guard; documented, private queue only) accepted. The owner record that goes away with the run is accepted: the sentinel's logs keep the start line.
- Acceptance, re-run on d9bbae88d:
  - `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts tests/check-plan.test.ts tests/suite-record.test.ts --maxWorkers=4` → exit 0, 397 passed
  - `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-157`, `node scripts/check-front-hygiene.mjs`, `pnpm typecheck:packages` → exit 0 each; tracker diff empty
- Probes: 10 independent mutants against `tests/heavy-queue.test.ts`: 8 killed, 2 survived (above). README checked against the suite records: 1 of 93 took longer than 15 min. The memory recording itself was not repeated.
- Not run, because the task goes back: rebase, pre-merge gate.
- Next: fix F1 and F2, then review of the new diff only.

### 2026-12-24T23:22Z · wf149-impl-T-P6-157 · in-progress → review
- Did (94c36737b):
  - F1: `acquireSlot` adds up the time between two consecutive polls that memory alone held back (`shortMs`, `shortAt`). Time behind a train, behind a busy processor, in the pause after a start or with enough memory does not count and does not reset the sum. README, PROTOCOL §14 and the comments say so.
  - F1 rows: "the longest wait stands still while …" for A (busy processor), C (the same with 50 GiB free) and B (a train ahead); each failed on the code of d9bbae88d (298 to 470 ms instead of at least 1490). One more row: the wait adds up over interruptions and ends.
  - F2 row: "enough of both does not end the pause after the previous start". The optional point too: "enough of both: …" now checks that `waitsFor` is gone from the slot record.
- Acceptance:
  - `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts tests/check-plan.test.ts tests/suite-record.test.ts --maxWorkers=4` → exit 0, 402 passed
  - the five new rows alone (`-t "the longest wait|does not end the pause"`), 16 runs, 8 at a time, load 32 → 16 times exit 0
  - `node scripts/check-plan.mjs` → exit 0 · `node scripts/check-plan.mjs --touches-diff T-P6-157` → exit 0 · `node scripts/check-front-hygiene.mjs` → exit 0 · `pnpm typecheck:packages` → exit 0
  - the ten static steps of §9.2 → exit 3 (their pass)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Mutations (hand-applied, against the memory-guard tests; 9 of 9 killed):
  - the pause ignored when memory can be read (F2) → `enough of both does not end the pause …`
  - `shortAt` never cleared → the three `the longest wait stands still …` rows; cleared only when next in the queue → the train row
  - the sum restarts after an interruption → `the longest wait adds up …`
  - the sum never grows; only the last interval counts; the null guard removed; the null guard inverted → `memory that never comes back …` and others
  - `waitsFor` left in the slot record → `enough of both: …`
- Generators and check-steps: no generator reads a changed file. No §8.1 hub.
- Deviations: none. Not rebased onto `main` (the reviewer's step).
- Open: none. / Next: review of the diff since 751533989.

### 2026-12-24T23:45Z · wf149-rev-T-P6-157 · review → done (approved, merged under §9.2)
- F1 and F2 are fixed. Reviewed: the diff since 751533989, and the whole diff against *Deliverables*, *Out of scope* and *Pitfalls* again. Tracker diff empty; no deviation claimed, none found.
- Re-run on aec8804d0 before the rebase: `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts tests/check-plan.test.ts tests/suite-record.test.ts --maxWorkers=4` → exit 0, 402 passed.
- Mutations (independent, 11, against the memory-guard tests of `tests/heavy-queue.test.ts`). Killed by the implementer's rows (6): busy time counts; time behind a train counts; the sum restarts; the sum counts double; the pause ignored when memory can be read; `waitsFor` kept. Four survived and got rows from the reviewer (test only, no code change):
  - the pause after a start counts → `the longest wait stands still while the previous run has just started`
  - time above the load limit counts → `the longest wait stands still while the load average is above its limit`
  - the pause ignored while memory is short; a used-up wait also lifts the processor bound → `a wait for memory that is used up does not lift the other conditions`
  - The eleventh, time with enough memory counts, survives and needs no row: with enough memory and nothing else in the way the run starts at that poll, except when the second look under the gate differs.
- The rows of the longest wait and of the pause, new ones included: 12 runs, 6 at a time, load up to 60 → 12 times exit 0.
- Pre-merge gate on the tree rebased onto ce4c730f6:
  - the four files above with `tests/load-flakes.test.ts tests/run-check-known-failures.test.ts` → exit 0, 474 passed
  - the eight guard files of the wave prompt (`tests/vitest-projects.test.ts` … `packages/front/test/adapter-effect.test.ts`) → exit 0, 312 passed
  - the ten static steps of §9.2 → exit 3 (their pass)
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-157` → exit 0 each
  - No package is touched, so no package suite. R4: no regenerated artifact.
- `pnpm check` exits 0: deferred to the sentinel (§9.2). baseline-only: not applicable, no full check run.
