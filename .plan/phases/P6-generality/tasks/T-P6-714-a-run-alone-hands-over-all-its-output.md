---
id: T-P6-714
title: "A test file that runs alone ends only when its output has been handed over: a green run was red because its totals were lost"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T16:10Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record-run.mjs"
  - "tests/test-record.test.ts"
  - "scripts/check-assumptions.mjs"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "scripts/check-determinism.mjs"
  - "scripts/check-harness.mjs"
  - "scripts/check-mutation-demo-copy.mjs"
  - "scripts/drt-mutation.mjs"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-tsir-goldens.mjs"
  - "scripts/hand-mutants.mjs"
  - "scripts/mutation-enumerate.mjs"
  - "scripts/mutation-ledger.mjs"
  - "scripts/mutation-runner.mjs"
  - "scripts/run-check.mjs"
  - "scripts/tsl-census.mjs"
  - "scripts/lib/step-child.mjs"
  - "scripts/lib/handed-over.mjs"
  - "scripts/low.mjs"
  - "tests/handed-over.test.ts"
  - "scripts/lib/record-key.mjs"
  - "scripts/check-steps/14-determinism.mjs"
  - "scripts/check-steps/71-census-freshness.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "scripts/check-steps/88-qadi-e2e-fresh.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/worker-result.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-714 — A run alone hands over all its output

> **Filed 2026-12-30T16:10Z under PROTOCOL §16** (O7) on the coordinator's order. Built after T-P6-709.

## Goal
The end of a run that is alone never loses a line, however late its reader is.

## Why
`packages/front/test/held-early.test.ts` was red twice on 2026-12-30, at 05:13 (92ec3330) and 16:58 (726c20d4a), local time: every line that came was green, and the totals were missing. For the second the exit code is kept too: 0.

- The script ends with `process.exit(green ? 0 : 1)`. Code 0 therefore says that every test had passed and the totals had been printed. An unfinished `await` at the end would give code 13.
- `execFile` gives the run a socket for its output. The kernel counts a short line there as much more than its length, so the socket is full after about 170 of vitest's lines. What does not fit waits inside Node, and `process.exit` throws it away.
- Reproduced without vitest: 401 short lines, then `process.exit(0)`. With a reader held for 1.5 s, 171 lines arrived, three times of three, with code 0 and without totals. Both kept outputs also stop after 171 lines with a tick, at different tests. With a reader that was not held on purpose it happened in one of three runs.
- When the script waits for its output first, all 401 lines arrived, six times of six.

It meets this file because it prints far more lines than most at its end, one for each slow test, and a busy machine makes more tests slow and the reader late.

## Scope
1. `scripts/lib/test-record-run.mjs` waits until its output has been handed over, and then exits.
2. A reader that never reads is not waited for longer than the limit of the run, and one that has gone does not make a red run green.

3. **Added by the coordinator, 2026-12-30:** the same pattern in our other scripts. These print their report or their findings and then call `process.exit`, so a pipe with a late reader can lose the end of them; the exit code stays right: check-assumptions, check-corpus-sourcemaps, check-determinism, check-harness, check-mutation-demo-copy, drt-mutation, gen-corpus-lean, gen-tsir-goldens, hand-mutants, mutation-enumerate, mutation-ledger, mutation-runner, run-check, tsl-census, and `lib/step-child.mjs`. The others print at most a few lines before it.
   - `ts-lean` itself does not have the fault: `packages/cli/src/main.ts` waits for both outputs since c3413cfb9 (2026-09-30). Tried with 3,000 errors and a reader held for 25 s: all lines, whole JSON, the right exit code.

## What applies
- The script is a part of every key, so the change ends all kept records once. It lands together with T-P6-712, which does the same.

## Acceptance criteria
- [x] A row with the real script and a test file of many slow tests, whose reader is held: all lines and the totals are there. It is red without the change.
- [x] The scripts of point 3 wait for their output, and a guard names a new script that prints a report and then calls `process.exit`.
- [x] A row: a red run stays red when its reader is late.

## Handoff log

### 2026-12-30T18:04Z · obj-O7-rev-421 · claimed → review
- **A test file that runs alone** (`scripts/lib/test-record-run.mjs`): after its totals it waits until both outputs have been handed over, and then exits. It does not write in blocking mode, since its workers would wait for a blocked output.
- **The 15 scripts of point 3** import `scripts/lib/handed-over.mjs` first: each line is handed over before the next statement runs.
- **A guard** (`tests/handed-over.test.ts`): a script that calls `process.exit` imports that module, or stands in a list of those that print a few lines at most.
- **Found by the gate parts, and repaired:** the step `71-census-freshness` copies `tsl-census.mjs` with a fixed list of its modules, and the new one was missing, so the step would have failed. Four steps did not declare the module, and five rows of the gate's table did not ask for their checks when it changes.
- **The record key** (`scripts/lib/record-key.mjs`): a comment only, that Node counts a CPU quota among the cores.
- **Red without the change, shown:** with main's `test-record-run.mjs` both new rows of `tests/test-record.test.ts` are red, the green run as well as the red one. A reader is held there while 600 tests print.
- **The outputs of 2026-12-30 fit:** those of 17:00 and 18:10 stop after the same line, 174, with exit code 0, though one has 584 bytes more. Landing place 1 has reproduced the loss by itself: 171 lines at 250, 400 and 1,000. `held-early` itself was not run with the repair.
- **Checked on 0f34d99eb:** `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`, `documents` 0; `gate-table`, `gate-readers`, `step-record` 234 of 234. **On the commits before it:** `test-record` and `handed-over` 261 of 261 (2a94699d8 with dd33cbb1f); 13 files that run or check the changed scripts 392 of 392, and the steps `14-determinism` and `71-census-freshness` for real (e1890df7d).
- **Not run:** the steps `88-qadi-e2e-fresh` and `88-census-generality-fresh`; the other changed scripts for real, beyond what the tests do; whole suites.
- **Not shown:** a reader that is gone, or one that never reads (point 2 of the scope). By reading: a write to a reader that is gone ends the wait or the run with an error, so it does not make a red run green; the limit of the run ends one that waits for ever.
- **Lands** in the round that ends all kept records, with T-P6-712, T-P6-680, T-P6-354 and T-P6-717, and not before.

### 2026-12-30T19:02Z · obj-O1-rev-430 · review → done (head fb179f2b5)
- **Did:** approved. At e0a70f708 I found one fault: a child of Node with the same output that had printed, and was killed or still lived, took the flag back, and lines were lost (170 of 3,000 arrived with a living child). d084eeec2 sets the flag before each write; fb179f2b5 has the gate run the guard when a script of `spec/scripts/` changes. No finding is open.
- **Acceptance:** the three criteria are met. Whole suites: in the gate.
- **Tree:** 6414a40a53e769603f6aeef9ec49bed1a47fee72 of fb179f2b5.
- **Probes:** with the module of e0a70f708 the rows with a killed and with a living child are red, the row without a child and the guard are green; on fb179f2b5 all four are green. Own trials at e0a70f708: the exit code stays 3 when the reader is gone; the comment on the CPU quota is true (400 % is 4 of 32 cores).
- **Commands:** on fb179f2b5: `handed-over`, `gate-readers`, `test-record`, `vitest-projects`: 309 of 309. Sixteen files that start the changed scripts were named, 14 ran (the configuration leaves the other two out): 378 of 378. The static steps passed; `check-gate-readers.mjs --any --since 0` ok, 1,217 of 1,217 test files with a record that counts. On e0a70f708, before the repair: nine files, 480 passed.
- **By the author, not repeated by me:** on d084eeec2 static-steps, guards, source-readers, source-rows, test-lists and documents, exit 0; handed-over, affected-tests, test-record and worker-result, 293 of 293. On fb179f2b5 guards, source-readers, source-rows and `gate-table` were still running when this was written; the author writes if one is red.
- **Not run by me:** the steps `88-qadi-e2e-fresh` and `88-census-generality-fresh`; any mutation run; whole suites.
- **Limits:** while its reader does not read, a script with this module answers no signal and no timer; the head of the module says so. `scripts/lib/step-child.mjs` writes its output to a file, where nothing was lost before either; there the import changes nothing.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none; none; none seen; no.
- **Valid for:** fb179f2b5, and a move of it whose range-diff shows only equal commits. It lands in the round that ends all kept records.

### 2026-12-30T20:02Z · obj-O7-rev-421 · after done: `scripts/low.mjs` (4c809cf45, on 19bdf9bf4)
- **Not covered by the approval of fb179f2b5:** `scripts/low.mjs` came to main with T-P6-706. When this task was joined with it for the round, the guard in `tests/handed-over.test.ts` was red: the script calls `process.exit`, did not import the module and stood on no list.
- **My first answer was wrong** (5945e8387): I put the script on the list of those that print a few lines at most, by reading. obj-O1-rev-430 showed a loss with a late reader: the command has the same output, and when it has filled the pipe, the last line of `low.mjs` is lost.
- **Repair** (4c809cf45): the script imports `scripts/lib/handed-over.mjs` first and is on no list. Against 19bdf9bf4 only `scripts/low.mjs` changes, by the import and its comment.
- **By the reviewer, on 4c809cf45:** the late reader gets everything, 2 of 2; `handed-over` and `script-limits` 5 of 5; no finding, on the condition that the runs below are green.
- **By me, on 4c809cf45:** `memory-scope` 79 of 79, green in both views; `check-gate-readers.mjs --any --since 0` for it ok; `static-steps`, `guards`, `source-rows`, `source-readers` 0. **Not run:** whole suites.
- **Open:** `scripts/heavy.mjs` stands on that list for the same reason, which was found by reading too. T-P6-723 first shows whether lines are lost there, then repairs it, and closes the kind with one shared end of a script and a guard (decided by the coordinator).
