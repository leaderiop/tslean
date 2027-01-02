---
id: T-P6-869
title: "A test stops a command by its processor time or by its standing still, not by the clock of a busy machine"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2027-01-02T02:39Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "tests/support/run-command.mjs"
  - "tests/support/run-command.d.mts"
  - "tests/support/command-family.mjs"
  - "tests/support/command-watch.mjs"
  - "tests/support/command-watch.d.mts"
  - "tests/run-command.test.ts"
  - "tests/recorded-tsir-faults.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "packages/cli/test/support/lean-replay.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/analyze-lean-replay-build.test.ts"
  - "scripts/lib/gate-rules.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-869 — A limit on a command of a test is not a limit on the machine

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-O7-rev-421, by order of the coordinator. Reviewer: a92d7a85af4dcdf1b.

## Goal
A command that a test starts is stopped when it has used too much processor time, or when it stands still. A busy machine alone stops none.

## Why
`tests/recorded-tsir-faults.test.ts` was red twice on 2027-01-02 (02:45, 03:32) by the 100 s limit of `runCommand`, at a load of 99 to 244. The command needs about 11 s of processor time. Each such red costs a repeat.

**How often, from the kept outputs of red test files** (`~/.cache/tslean/test-record/red-outputs`, 201 files, the oldest of 2026-12-31T02:31Z; a red that vitest itself repeated is not among them). Rows that start a whole command:

| File | Red by a limit | Which limit |
|---|---|---|
| recorded-tsir-faults | 4 | the command's 100 s twice, the row's 120 s twice |
| run-check-known-failures | 4 | the row's 90 s, one row with several commands |
| check-step-10-adapter | 4 | the hook's 120 s; all before T-P6-784 repaired it on 2026-12-31 |
| analyze-lean-replay-build | 1 (3 rows) | the command's 100 s |
| analyze-lean-replay | 1 | the row's 120 s |
| pipe-11-lean-run | 1 | the row's 120 s |

*Corrected after reading the outputs:* the red rows of analyze-lean-replay and of pipe-11-lean-run do their work in the process of the test, and no command of theirs was stopped. pipe-11-lean-run is therefore not changed. The rows of analyze-lean-replay that start the CLI have moved, since they share its helper.

So the limit of the row has to give way too: each command in it has a limit of its own.

## Instructions
1. `runCommand` gets a limit by processor time (`processorMs`), of the command and its descendants, with standing still on the clock as the second condition. One helper, and the one reader of processor time that exists (`processTime` in `packages/drt/src/given-time.ts`).
2. The rows above move to it, but for check-step-10-adapter, which was not red since its repair.
3. Rows: a command that spins is stopped by processor time; one that sleeps for ever by standing still; one that is slow because others run is not stopped.

## Acceptance criteria
- [x] The three rows of step 3
- [x] What the command had started is ended in both cases
- [x] The files of the table are moved and green, but for check-step-10-adapter (step 2) and pipe-11-lean-run (see the correction)
- [x] Hand-applied mutants of the rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Rows that do their work in the process of the test and were red by the timer of vitest: kept-library (11 outputs), another-program, changed-built-in-table, unlinked-names, syntax-against-node, the row `--jobs` of the cli's drt test. No command is stopped there.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T03:47Z · obj-O7-rev-421 · claimed → review
- Did: branch `tsl/T-P6-869`, one commit, 07aafaa8d. `runCommand` takes `processorMs` in place of `limitMs`, with `stillMs` (100 s) beside it. A process between the test and the command (`command-watch.mjs`) reads `processTime` four times a second, since the test itself is blocked. It stops the command when the command and its descendants have used `processorMs`, or when over `stillMs` they used the processor or waited for it less than a hundredth of that time. What ends the descendants stands in `command-family.mjs` now, for both. The `features` check of the gate names that module.
- Moved: recorded-tsir-faults (60 s of processor time), run-check-known-failures (20 s), and the runs of the CLI in the two analyze-lean-replay files that give no limit by the clock (50 s). Their rows have a limit of an hour (`ROW_OF_COMMANDS_MS`): each command in them has its own.
- Measured at a load of 120 to 160: the dearest command used 11.9 s of processor time in 26 s by the clock (recorded-tsir-faults); analyze at most 6.8 s; run-check about 1.4 s.
- Acceptance: on 07aafaa8d, at low weight and a load of about 84, 11 test files with 300 rows, all green in 148 s: run-command, recorded-tsir-faults, run-check-known-failures, both analyze-lean-replay files, run-check, blocking-calls-guard, gate-imports-guard, gate-readers, gate-table, vitest-projects. `61-typecheck-tests` → 0.
- Tree: 8639793733798a7ad138e70222396ad811c705dc; base be5bc620a.
- Probes: 21 mutants by hand on tests/run-command.test.ts. 17 were killed at once. Of the four that lived, one showed a variable that was not needed (removed), and three got rows and are killed now. Five of the 17 are by the time limit of the run (300 s): with them the tests did not end. They ran before `endFamily` moved to its own file; its text did not change.
- Regenerated artifacts: unchanged.
- Flakes: none seen.
- Evidence: 07aafaa8d.
- Deviations: none.
- Not run: `pnpm check`, whole suites, Stryker, and a run with the machine as busy as in the two reds (load 244).
- Open: a command that waits for the disk or for a lock for 100 s, without wanting the processor, counts as standing still. So runs that build Lean keep their limit by the clock. Without `/proc` the limit is `stillMs` by the clock.
- Next: review by a92d7a85af4dcdf1b.

### 2027-01-02T04:05Z · obj-O7-rev-421 · review → review (535bed183, after the findings of a92d7a85af4dcdf1b)
- Did: two repairs in one commit on the one reviewed, which is unchanged by range-diff (98c8cd1b4). (1) The row about a full slot directory no longer measures 60 s by the clock. (2) An error of Node, such as too much output, comes before the answer that the watching process wrote. No row shows (2): neither the reviewer nor I have seen both at once.
- Acceptance: on 535bed183, each at low weight: the nine quick checks green (documents, plan-state, static-steps, guards, source-readers, source-rows, test-lists, `check-test-types.mjs`, `check-gate-readers.mjs --any`); static-steps with `TSL_PARTIAL_OK=1`, as it is a part of the whole check. run-command, recorded-tsir-faults, run-check-known-failures and both analyze-lean-replay files: 110 rows green, 130 s, load about 67.
- Tree: 8ac6131d2cc587ef1894ad4b9713e54d94b16dc9; base 5477c0150.
- Open: analyze-lean-replay-build holds that each function takes less than 3.5 s by the clock, since the build of 4 s must not be in it. That is a measure and no limit, and it was never red in the kept outputs; it stays.
- Not run: as in the entry before.

### 2027-01-02T05:53Z · a091-successor-2 (obj-O3) (reviewer) · review → done (93f168498)
- **Read:** both commits, 98c8cd1b4 and 535bed183. In the landing they are 631b37009 and a99158200, unchanged by `git range-diff`. My two findings at the first head are repaired in the second commit.
- **Gate of landing place 2; I read its log.** Whole on 93f168498 (tree c702895d5), 06:08 to 06:52: 40 checks green, none red. Among them front-first 987 s, front-suite 1,414 s, cli-suite 1,875 s, script-tests 1,230 s, translate-first 543 s, drt-suite 260 s and the census of the foreign projects 339 s. lean-build, recorded-tsir, library and legacy-determinism were kept from an earlier green run on the same inputs.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.
