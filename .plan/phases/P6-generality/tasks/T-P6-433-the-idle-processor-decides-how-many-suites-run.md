---
id: T-P6-433
title: "Six suites waited while 58 % of the processor was idle, because one suite only may run beside a full check: the idle processor and the memory decide, up to the number of runs the idle rule can carry"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-27T21:25Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/check-slots.mjs"
  - "scripts/heavy.mjs"
  - "scripts/check-steps/README.md"
  - ".plan/PROTOCOL.md"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/suite-record.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-433 — The idle processor decides how many suites run

> **Filed 2026-12-27T21:25Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A suite waits for processor or memory that is missing, and not for a count, as long as the full check keeps its right of way.

## Why
On 2026-12-27 at 22:23:50 one full check and one suite ran, 58 % of the processor was idle and six suites waited, three of them the gate of a critical repair. In a sample every 30 s from 22:12 to 22:24, 22 samples had the head of the queue held by the count alone, and in 19 of them 25 % or more was idle; at least 43 GiB of memory were available all the time.

## Read first
- `scripts/lib/check-slots.mjs` (`nextInQueue`, `heldBack`), "The heavy-run queue" in `scripts/check-steps/README.md`, T-P6-167 (two suites beside a full check, taken back on 2026-12-25; both causes are repaired since).

## Instructions
1. The bound on the number of runs follows from the idle rule: each start needs a quarter of the processor, so four runs together, a full check counted as one.
2. A full check starts when at most one suite is live, and holds back the suites behind it, as now.
3. The memory a suite needs to start grows with the suites that are live.
4. Say in the usage and in PROTOCOL §14 how a run of a gate that is about to merge goes first.

## Acceptance criteria
- [x] Rows with a simulated clock, processor and memory; hand mutants
- [x] A rule for going back, with what is read for it
- [ ] The waiting time before and after, from the same sampler, and whether the full check got slower
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:33Z — obj-O3-375 — claimed → review
- **Measured:** the queue, the processor and the memory every 30 s from 22:12 to 22:33 on 2026-12-27. In 39 of 43 readings a run waited. The count alone held the head back in 29 of them, and in 26 of those a quarter or more of the processor was idle; two of the 26 were a full check that waits for all suites but one, which stays so. 43 GiB of memory or more were available. The queue keeps no records of its own, so there is no number for the whole evening.
- **Did:** `RUN_LIMITS` is four runs together, at most one of them a full check, which starts beside at most one suite and holds back what is behind it, as before. Four is what the idle rule can let start on a machine that does nothing else. A suite needs 4.2 GiB more for each live suite, the measured peak of a package suite.
- **A count is still needed:** the guard reads the last 20 s. A full check that starts its tests after three suites were let in takes the processor they had. No measurement here says how many suites it bears; the trial of T-P6-167 had 2 red of 5 with two, from two causes repaired since. So the count stays as a bound, with a rule for going back in `scripts/check-steps/README.md`.
- **A gate goes first:** `--train` did that for suites already, and no waiting run of that evening's readings had it. The usage, the header of `heavy.mjs` and PROTOCOL §14 say now that every run a merge waits for has it. `scripts/gate.mjs` adds it to every suite it starts, but not to the stress part of the front suite, for which the merge does not wait. It passes waiting runs; it stops none that runs. A green suite of a gate that ran before this change counts as missing once, because its command is another one now.
- **Not known:** whether the full check gets slower. That needs the sentinel runs after the merge: criterion 3 stays open.
- **Effect:** a waiting run keeps the rule of its own copy of the script, so it comes with the rebase of each branch. A waiter of an older copy that is at the head keeps the old limit until it has started, and the new ones wait behind it: an old copy slows them too. Two equal suites that start at once both run; the second finds the record of the first only when it waited.
- **Tests:** heavy-guards, heavy-queue, suite-record, check-slots, check-plan: 448 passed, then gate and check-plan after the change of the table: 315 passed. Ten mutants made by hand, all killed. The whole check was not run.
- **Cost:** `check-slots.mjs` is in the records of 24 test files, 995 s of run time by an earlier count, once.

### 2026-12-27T21:40Z — obj-O3-375 — after the first look of a091f9b5d6dddef27
- **Found by the reviewer, with real processes:** the full check of the sentinel has no `--train`, and every suite of a gate has it now. A new gate suite every 0.7 s kept a waiting full check out for as long as they came.
- **Repaired:** a full check that has waited 15 minutes (`FULL_YIELD_MS`) goes before the trains. Its ticket says that its copy knows the rule (`ages`); a full check of an older copy does not age, because it would wait for a train that waits for it. Trains can keep it out for these 15 minutes; then it waits only for a full check that runs or came before it, for the live suites to end, for old copies, and for the guard.
- **Rows:** the order before and after the 15 minutes, an old ticket, the stream (with and without the rule), and a real wait with the clock put forward.
- **The rule for going back** could not be measured: no two full checks run the same files. It compares each file with itself now, and says who reads it, when, and that a restart of the sentinel goes on counting.

### 2026-12-27T21:44Z — a091f9b5d6dddef27 — review → done (approved)
- Judged at 2921bbdfd (not ready: a stream of gate suites kept the full check of the sentinel out; the time rule for going back compared runs that are never equal) and at 68250bff7 (approved), by another agent than the author.
- With real processes in private slot folders, copies of this branch and of main mixed, the guard's idle share set to 0: starts of six and seven waiters in three folders stay apart by the pause; never more than four live, never two full checks.
- The stream, `FULL_YIELD_MS` shortened to 4 s in a copy: 3 suites live, a full check, 18 more gate suites. The full check starts after the 5 that came in the first 4 s, also when half of the suites are of the old copy. A full check of the old copy starts last, as before, and nothing blocks. A second overdue full check behind a live one lets the suites pass.
- A killed holder whose command ignores TERM keeps its place until the command is gone (10 s); a pid used again is seen at once.
- Limit: an old copy at the head of the queue keeps the old numbers for all behind it.
- **Open:** criterion 3. It needs the first six full checks of the sentinel after the merge; the author reads them by the rule in `scripts/check-steps/README.md`.
- `pnpm check` → deferred to the sentinel (§9.2).
