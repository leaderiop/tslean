---
id: T-P6-719
title: "The script tests of a landing run eight at a time"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T18:20Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/run-check.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "tests/declared-inputs.test.ts"
  - "scripts/check-steps/README.md"
  - "tests/heavy-queue.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-719 — Eight places for the script tests of a landing

> **Filed 2026-12-30T18:20Z under PROTOCOL §16** (O7) from the study of script-tests that the coordinator ordered.

## Goal
The suite `script-tests` of a landing uses the memory and the cores that it may have, as front, cli, translate and drt do since T-P6-703.

## Why
Measured in the gate of landing place 1 of 2026-12-30 (7a25e493d; every file ran, as the settings had changed): 1,747 s on the clock, 4,640 s of processor time, 7.8 of 40 GiB of memory. It is the longest suite of that gate.

- 173 test files run alone, four at a time. For the first 580 s these are the same four: test-reuse, kept-results, declared-inputs, test-record.
- The files hold a place for 6,912 s in all. The runs that the output names take 4,963 s of that. 1,872 s are second runs of thirteen files whose inputs are declared by hand (`reads` in `scripts/lib/declared-inputs.mjs`), which the output does not show.
- From these times, longest first, one can work out the clock. With four places it gives 1,728 s, so it fits.

| | Clock, worked out |
|---|---|
| Four places, as now | 1,728 s |
| Eight places | 865 s |
| Eight places, and the second runs not in the landing | 631 s |

Not in the sum: with more at a time each file can take longer on a busy machine.

## Scope
1. In a landing `run-check.mjs --tests-only` runs eight test files at a time. A run by hand and the full check stay as they are.
2. The memory of each file is known (T-P6-587) and keeps the large ones apart; that stays.
3. Tests that watch processes, load or memory are the ones that could be red with more beside them: run the whole suite so once before it lands.

4. The output names each second run and their sum (coordinator, 2026-12-30: whatever is decided on T-P6-720).
5. The whole run with eight places is the one ahead of the round in which this lands, on the joined head, so that its results count for the gate (coordinator). Before that the files that watch load, memory or processes run eight at a time.

## Acceptance criteria
- [x] A row: a landing gets eight places, a run by hand four.
- [ ] One whole run with eight places is green, with its clock, processor time and memory beside the numbers above.

### 2026-12-30T20:06Z · obj-O7-rev-421 · in-progress → review (code 20124bce8)
- **Eight places:** `run-check.mjs --tests-only` runs eight test files at a time below a landing (`testFilesAtATime` in `scripts/lib/check-slots.mjs`). A run by hand and the full check stay as they are. The output says how many files run at a time.
- **The second runs are named:** the line of a declared file and the sum say how long its second run took, the one with nothing but its declared list. The output hid this time before.
- **Checked on 20124bce8:** the 8 new rows green; `heavy-queue` 62, `test-reuse-commands` 12, `declared-inputs` 29, the last two in both views; `check-gate-readers.mjs --any --since 0` for the three ok; types of the test files; `static-steps`, `guards`, `source-readers`, `source-rows`, `documents` 0. The 20 test files that watch processes, load or memory, eight at a time: exit 0.
- **Open, the second criterion:** the whole suite with eight places has not run. By the coordinator's order it runs once, ahead of the joined head of a round, and its clock, processor time and memory come here beside 1,747 s and 4,640 s.
- **Lands** in the round after round 3 of landing place 2; it changes files of the declared lists, so the records of those files end.

### 2026-12-30T20:29Z · obj-O7-rev-421 · the whole run with eight places, and the rest that goes to vitest
| | Four places (the gate of 7a25e493d) | Eight places (1af1b0558, head of round 3) |
|---|---|---|
| Clock | 1,747 s | 1,056 s |
| Processor time | 4,640 s | 4,580 s |
| Memory, at most | 7.8 of 40 GiB | 8.5 of 40 GiB |
| Test files | 173, alone | 176: 175 alone, 1 in vitest, none reused |

- **How:** `TSL_VITEST_WORKERS=8 node scripts/run-check.mjs --tests-only tests/`, once, 20:11:29Z to 20:29:05Z. That head does not hold this task, so the number was set by hand.
- **The two are not alike:** not the same commit, and this run had the lowest weight on a machine with a load of 45 to 71 before and after, beside a landing. So 1,056 s is no promise for a landing. The file with the longest first run, `test-reuse`, took 494 s.
- **Not green as a whole:** 175 files are green. `tests/drt-mutation-fresh.test.ts` is red in 2 of 35 rows, alone as well as in vitest: 458 of 717 results in the committed `.reports/tsl/drt/mutation.json` are older than an input they share. Landing place 2 had said before that the new report was still to come. It has nothing to do with the places. The seven test files that start Stryker do not run (D-21).
- **Added on the reviewer's point** (684a28b6e, a54edf3e0, 082b7cafe): the files that go to vitest have eight at a time too, when they fit into the memory. Before, less room gave more workers. The whole of `tests/test-reuse.test.ts` is green: 107 of 107 in both views, on d5d6a6594.

### 2026-12-30T23:48Z · obj-O1-rev-430 · review → done (head 74c2cfe0c)
  - **Did:** read the whole change and approved it. A landing starts `run-check.mjs --tests-only` directly, so the eight places take effect there; a run by hand and the full check keep four. The output names the second run of each declared file, and their sum.
  - **Acceptance:** the first criterion is met by its row. The second stays open: the whole run with eight places exists, with its numbers (1,056 s clock, 4,580 s processor time, 8.5 of 40 GiB), but it was not green as a whole. 175 files were green and `tests/drt-mutation-fresh.test.ts` was red for old results in the committed mutation report, which the places do not touch. On 74c2cfe0c the author reports that file green, 35 of 35. Whole suites: in the gate; the first landing with this change is the green whole run that is missing.
  - **Tree:** 74c2cfe0c on 1dff27191, own worktree, nothing uncommitted.
  - **Probes:** none planted.
  - **Commands:** on 74c2cfe0c, by me: heavy-queue, test-reuse-commands, declared-inputs, test-reuse, check-slots, handed-over and script-limits, 235 tests, exit 0. `test-record.mjs run tests/test-reuse.test.ts`: 107 of 107 alone (325 s) and again with nothing but its declared list (268 s). `check-gate-readers.mjs --any --since 0`: ok, 1227 of 1227 test files with a record. Static steps: the partial run passed.
  - **By the author, not repeated by me:** source-readers and drt-mutation-fresh on 74c2cfe0c, green; the whole run with eight places, on 1af1b0558 with the number set by hand.
  - **Not run by me:** the whole suite of script tests; `pnpm check`.
  - **Limits:** 1,056 s is no promise for a landing: another commit, the lowest weight, a busy machine. A file can take longer with seven beside it.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** none.
  - **Valid for:** 74c2cfe0c, and each rebase of it whose range-diff shows only equal commits.

### 2026-12-31T01:30Z · obj-O7-rev-421 · eight places in the gates of a landing
From landing place 1, the check `script-tests` in the two gates that landed this task:

| | Gate of 01:08 CET, first full pass | Gate of 02:06 CET |
|---|---|---|
| Clock | 1,625 s | 702 s |
| Processor time | 5,084 s | 4,050 s |
| Memory, at most | 6.3 of 40 GiB | 10.3 of 40 GiB |
| Test files | not known, its log was overwritten | 74 run, 367 reused |

- The second one says "8 test files at a time" and names 13 second runs, 1,074 s of the places together. So a landing gets the eight places, and the memory is enough.
- **Not a comparison with 1,747 s:** other files and another load, 75 to 95 with the gate of place 2 and runs ahead beside it.
- **Criterion 2 stays open:** no run is known that was whole, with nothing reused, and green.
