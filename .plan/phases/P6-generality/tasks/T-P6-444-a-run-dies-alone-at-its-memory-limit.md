---
id: T-P6-444
title: "One run can take the memory of the whole machine, and the kernel then stops what it likes: every run of the queue has a limit of its own and dies alone"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-27T22:23Z
size: M
priority: critical-path
depends_on: [T-P6-433]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/run-check.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/record-key.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/known-failures.mjs"
  - "scripts/lib/live-reporter.mjs"
  - "scripts/check-steps/README.md"
  - "tests/memory-scope.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/test-reuse.test.ts"
  - ".plan/PROTOCOL.md"
  - "fixtures/README.md"
  - "packages/translate/test/recorded-tsir.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/test-record.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/support/user-systemd.ts"
  - "tests/test-reuse-during.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-444 — A run dies alone at its memory limit

> **Filed 2026-12-27T22:23Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A run that takes more memory than its kind ever needs ends red by itself and says why. Every run beside it goes on.

## Why
On 2026-12-27 at 23:20:27 the kernel killed one node process that held 56.8 GiB (59,534,224 kB). The machine has 93 GiB. The load was above 200 for some minutes and every other run suffered.

## Read first
- `scripts/heavy.mjs`, `scripts/lib/check-slots.mjs`, the part "Memory" of `scripts/check-steps/README.md`, the handoff of T-P6-433.

## Instructions
1. Measure the peak of each kind of run first. `heavy.mjs` starts each run in a scope of its own (`systemd-run --user --scope`) with a limit on memory and on swap above that peak. Where no scope can be made, a watch on the memory of the process group does it, and the run says which of the two it has.
2. A run that dies this way is red with one plain line: the limit, the peak and the test files that were live. It is never green, never recorded, and never "no result".
3. The peak of memory of each test file goes into its record.
4. The findings on single steps and on a stopped gate moved to T-P6-447.
5. The README names what still has no limit.

## Acceptance criteria
- [x] Red rows: a process above its limit dies alone, and a second run beside it ends normally; with a scope and with the watch
- [x] Rows: no record and no green for a run that died; the line names limit, peak and live files
- [x] Hand mutants of each
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T00:35Z · obj-O3-375 · claimed → review
- Did: `heavy.mjs` starts each run in a scope of systemd of its own, with 16 GiB for a suite and 40 for a full check and no swap; without systemd a watch on the process group does it, and the start line says which (`scripts/lib/memory-scope.mjs`). `pnpm check` without `heavy.mjs` enters a scope when it takes its slot. A run that dies of its memory ends with 137, has no record, and names the limit, the peak and the test files that were live.
- Did, on the coordinator's order: a test file or a step that was live when the kernel ended a process of the run for memory keeps no green record, whichever way the run was started. When the live files cannot be told, no file of that run keeps one, and the output says why (`harmSince`, "no record: <reason>").
- Did: the peak of each file that ran alone is in its record.
- Peaks: the table in `scripts/check-steps/README.md`, all by reading runs that were needed anyway, but for `packages/translate` with `TMPDIR` unset, which ran for this: 4.6 GiB counted of the 16 allowed, 3.5 held, exit 0, 5,022 tests, 583 s. The highest is 46 % of its limit, so 16 and 40 stay.
- Probes: 12 hand mutants of the gap with the records, all killed; those of the first part and of the join with T-P6-416 are in the review entry.
- Flakes: one row over its time limit at a load of about 110, green alone.
- Deviations: 1. Acceptance names a second run beside the one that dies; the row uses small limits, not 16 GiB. 2. The peaks are of single runs, not the highest of many.
- Open: `nice` does not count between two scopes (README, "Who shares the processor with whom"); T-P6-447 takes it. What has no limit still stands in the README.
- Next: this branch lands with T-P6-416 below it, after T-P6-431, which is on `main`.

### 2026-12-28T02:39Z · obj-O1-rev-262 · review → done
- **Approved,** with the measured peaks: the highest run held 46 % of its limit. The parts that I wrote myself (three commits after the join with T-P6-416: a file that runs in a view asks for deaths and has its peak, the rows with a real scope in a run alone, the programs of systemd on the hand lists) were read and approved by obj-O3-375.
- **Found in the first review and repaired:** `INVOCATION_ID` and the folder of the live files were in the keys, so every run of the queue would have ended all records; the watch without systemd ended only the group of the run, not a child with a group of its own.
- **Mutants:** 19 of this review in the scope, the watch and the records; 8 were alive at first and are killed by new rows. The 36 mutants of the key on the joined head are in T-P6-416, 9 of them of this task or of the join, all 9 killed.
- **Run:** 26 test files, 1,223 tests, green, on f26df7c19; `tests/memory-scope.test.ts`, 26 rows, on 1172df9cd; the tests of the gate and of the plan, 415, on 31fe925a2.
- **Known and left for T-P6-447:** `nice` before `heavy.mjs` does not make a run step aside any more, and the guard counts the time of niced runs of the queue as idle. It moves when a run starts, not what a record says.
- **Deferred:** `pnpm check`, to the sentinel.

### 2026-12-30T18:28Z · obj-O7-rev-421 · done → done
- **A repair of one row, for review;** the status stays, since T-P6-447 and T-P6-452 depend on this task.
- **Why:** "the kernel really ends the child" was red in the full check of main on bd681d4a0. The kernel's log of 18:58:26 shows two processes ended in one second in the scope of the row: the greedy child (1.49 GB), and then vitest (48 MB). So the file was red, where the row expects a green one without a record. Likely the memory of the child was not yet free again; that is not proven.
- **Did:** the row counts the ended processes. With more than one it is tried again, at most five times in all, and each time there must be no record. With one it has to be green at once, without a record, and the second check has to run the file again. Only `tests/test-reuse.test.ts` changed.
- **Run:** the row 20 times, 0 red, one process ended in each by the journal, so the new branch for two was not taken in these runs. The whole file: 107 rows, green.
- **Open:** nothing forces the second ending, so that branch is only read, not seen.

### 2026-12-30T19:03Z · obj-O1-rev-262 · done → done
- **Did:** read the repair of the row (bd95ec1a1), approved. It does not weaken the row: a record after any try, a green file with two processes ended, or five double endings in a row still turn it red.
- **The new branch, tried in a throwaway change of the row:** when the retry is taken after one ended process, the row is green. When the file is red in each try, the check for "no record" held four times and the row is red in the end. So both parts of the branch have run, but never with two processes really ended by the kernel.
- **No record after a red file, by reading:** a file that is red alone gets a note in the store only if it was green alone before, or left a process behind (`test-reuse.mjs`, `unproven`). In this row it was never green.
- **Run by me on 761188273:** the row ten times, 0 red; the whole file, 107 of 107; `static-steps`, `source-readers`, `source-rows` 0.
- **Not shown:** why the kernel ended the second process.

### 2026-12-30T20:07Z · obj-landing-1 · done → done
- **Landed again** as d038954d3, with eight other tasks. The gate was green on 1303b8d84 (20:47:56 to 21:02:33); its merge step then said that the landing before, b013168df, would be lost in part, and I answered with `--without b013168df`.
- **Reason:** b013168df is in `main` and in the branch, so nothing of it is taken back. What differs is the row of `tests/test-reuse.test.ts`, which this task repaired itself (9abbbbf6a).
- **Checked by me:** both are ancestors of `main` and of the judged head, and the code of `main` after the merge equals the judged head.
