---
id: T-P6-447
title: "Work that can wait holds back a landing: suites outside the queue and without --train run at a low priority, and the queue counts their processor time as free for a landing"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-27T22:52Z
size: M
priority: normal
depends_on: [T-P6-444]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/run-check.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/stand-back.mjs"
  - "scripts/check-gate-readers.mjs"
  - "scripts/hand-mutants.mjs"
  - "tests/hand-mutants-file.test.ts"
  - "tests/support/hand-mutants-repository.ts"
  - ".plan/PROTOCOL.md"
  - "vitest.config.ts"
  - "scripts/check-steps/README.md"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/gate.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "tests/vitest-projects.test.ts"
  - "tests/test-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-447 — A landing takes the processor from work that can wait

> **Filed 2026-12-27T22:52Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A run that a landing waits for starts at once when what fills the processor is our own work that can wait.

## Why
Measured by the coordinator on 2026-12-27 at 23:52: the two suites of the joint gate were first in the queue and could not start, because 8 % of the processor was idle and the guard asks for 25 %. About 12 of our 18 busy processors went to targeted runs outside the queue, 4 of them to tests that a gate repeats anyway.

Found on 2026-12-28: processor time is shared between the scopes of systemd first, and `nice` counts only inside one. Two busy processes on one core for 8 s: in the same scope nice 19 got 1.71 s beside 7.81, in two scopes 3.98 beside 3.97; with `CPUWeight=5` on its scope 0.96 beside 7.49. Since T-P6-444 each run of the queue has a scope of its own, so:
- `nice` before `heavy.mjs` has no effect on how that run stands to the others any more;
- the guard counts the time of niced runs of the queue as idle, and it is not free;
- all work outside the queue is one group, and gets together as much as one run of the queue.

## Read first
- The parts "Guard" and "Limits" of `scripts/check-steps/README.md`; T-P6-433; T-P6-444, whose scopes this uses.

## Instructions
1. Measure first: how much of the processor goes to runs of a landing, to our other runs in the queue, to our runs outside it, and to others.
2. Suites without `--train` and runs outside the queue get a low priority: a low `CPUWeight` of their scope where there is one, since `nice` does not count between scopes, and nice 19 elsewhere. Runs of a landing keep the normal one. Say what still starts outside without it.
3. For a run of a landing the guard counts the processor time of our own low-priority runs as free. The limits on memory stay as they are. Today the guard counts all niced work as idle for every run: with this change a run that can wait must not start on top of others that can wait.
4. A test with a time limit must not be red only because its run has a low priority. Compare the time of each test file in both ways under load, and say how that is judged.
5. Single steps of a gate (`run-check.mjs --step`) take slots without a kind, which the queue does not count. Give them a label with the step and the gate, and a place that fits what they use: one took 10.6 GiB on 2026-12-27.
6. A gate that is stopped takes its stress part with it. A waiting run whose worktree has moved to another head says so.
7. Added 2026-12-29 on the coordinator's order: `heavy.mjs --train` is refused, with a clear sentence, when it was not started by `gate.mjs`, `gate-together.mjs` or the watcher of `main`. On that day two runs of hand mutants and one of `compare-outputs`, each of a task worktree, were started with it and held two of three slots while a landing waited with four suites. Which scripts pass it on by themselves: `queued` in `scripts/lib/gate-rules.mjs`, for the gate, and `measure` in `scripts/check-gate-readers.mjs`; `compare-outputs`, `record-tsir`, `verify` and the watcher do not.
8. Added 2026-12-29 on the coordinator's order: `hand-mutants.mjs` asks between two runs whether a landing waits. Then it puts the file back, writes the answers and the rest of the list, and ends with an exit code of its own. A later run goes on from that file, and takes its green runs as long as the tree is the same. Found by ae7abec53ee039d37: a run of 24 mutants had held a place in the queue for 814 s while place 1 waited.

## Acceptance criteria
- [ ] The measurement of 1, and the wait of runs of a landing before and after
- [ ] Rows for 2, 3, 5 and 6; hand mutants
- [ ] A row for each side of 7: a gate may, a task worktree may not
- [ ] Rows for 8: the parts together say what one run says; nothing of an earlier part counts on another tree; a kill whose tests were not green since still needs that
- [ ] No test file red from priority alone in the comparison of 4
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T18:53Z · obj-O3-375 · claimed → claimed, two points of the review of a16a6959638695214
- A scope that begins or ends inside the window of the measurement counts as busy (row "a group that is in one reading only"). This can only delay a start.
- `ownStress` is there so that a gate that is ended by a signal takes its stress part with it (row in `tests/gate.test.ts`). That the stress part does not stand back comes from `belowGate`, not from `ownStress`.
- Branch `tsl/T-P6-452-on-479`, together with T-P6-452. It is rebased once more when T-P6-479 is final.
