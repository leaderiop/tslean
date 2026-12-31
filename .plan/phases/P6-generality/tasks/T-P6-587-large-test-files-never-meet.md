---
id: T-P6-587
title: "A test file starts only when its known memory fits beside those that run, so the large ones never meet"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T00:15Z
size: M
priority: critical-path
depends_on: [T-P6-479, T-P6-583, T-P6-703]
human_gate: null
touches:
  - "docs/cli.md"
  - "packages/cli/src/pipeline/defects.ts"
  - "packages/cli/test/ended-checker.test.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/ended-checker.test.ts"
  - "scripts/check-steps/README.md"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/test-reuse.test.ts"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/file-memory.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-table.test.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "packages/smt/test/support/solver-bound.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-587 — Large test files never meet

> **Filed 2026-12-29T00:15Z under PROTOCOL §16** (O3) by obj-O2, on the coordinator's order.

## Goal
No run takes more than 85 % of its memory limit, and the suite is not slower than with 4 files at a time.

## Why
Two cli suites took 13.4 and 15.5 GiB of their 16 (counted; 12.3 and 14.6 held). The four largest files of that suite take 16.2 GiB together, and nothing keeps them apart.

## What applies
- The runner can steer nearly everything: in the gates of 28 December nearly all test files that ran went through `eachOf` of `scripts/lib/test-reuse.mjs`, and mostly 0 or 1 for each suite (13 at most) through vitest, after the others have ended. A record already holds the peak of its file (`memory`, MiB).
- All files go through vitest when there are no records (GitHub, `TSL_CHECK_PROFILE=local`), the reuse is off, or no key can be made. There a file cannot be steered.
- T-P6-526 lets a run take MORE files than its number while the machine is idle, and looks at their peaks. The given number itself starts without a look. This task is that half; how many more files may run stays with T-P6-526.

Computed from the times and peaks in the logs of real gates, the longest file first and the first that fits (no measurement; more files at a time also make each slower):

| suite | 4, no rule | 3, no rule | 4, sum up to 12 GiB | 8, sum up to 12 GiB |
|---|---|---|---|---|
| cli, 76 files | 1,272 s, 15.3 GiB | 1,696 s, 12.9 GiB | 1,272 s, 12.0 GiB | 1,180 s |
| translate, 390 files | 1,799 s, 12.0 GiB | 2,399 s, 11.2 GiB | 1,800 s, 12.0 GiB | 912 s |
| front, 314 files | 863 s, 4.7 GiB | 1,150 s, 4.1 GiB | 863 s, 4.7 GiB | 431 s |

## Instructions
1. The next file is the first waiting one, the longest first, whose peak fits: the sum of the peaks of the running files and its own stays under the limit of the run less a reserve. 12 of 16 GiB is the start value: 85 % is 13.6, and the runner and the files kept in memory took up to 1.1 GiB beside the held.
2. A file without a known peak counts as the largest known one of the run.
3. When nothing runs, the next file starts whatever its peak is, so a file larger than the limit runs by itself and nothing waits for ever.
4. A full check has steps beside its test files: its reserve is larger, from its measured peaks.
5. For the files in vitest a fixed number: 3 at a time when the four largest of them do not fit (the three largest of cli are 13.2 GiB), else the given one. `vitest.config.ts` raises a number below 4 to 4 today.
6. `eachOf` is changed on the branch of T-P6-526 too: agree with its owner before the first edit.
7. A small text that lands with this task, once T-P6-578 is on main (the coordinator, the wording by a868d9042a7000864). When TypeScript crashes by itself, `ts-lean` says that it "was ended from outside, or ran out of memory; run it again", and a second run says the same. It becomes: "the TypeScript process was ended from outside, ran out of memory, or crashed; run it again. If it says so again, TypeScript itself fails on this project".

## Acceptance criteria
- [ ] The new text of instruction 7 stands in the error, the help and docs/cli.md, and both `ended-checker.test.ts` hold it
- [ ] Rows with planted peaks: four large files never run together; a small one passes a large one that does not fit; a file larger than the limit runs, by itself; a file without a peak counts as the largest; each row red without its rule
- [ ] A cli suite with every file run: at most 13.6 GiB counted, and its wall time beside one with 4 files and no rule at a like load
- [ ] A full check: at most 34 GiB counted
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- More files than the given number: T-P6-526

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T00:18Z · obj-O2 · agreed with the owner of T-P6-526, before any code
- One rule, no two side by side: one function answers "may this file start now?" from the peaks of the running files and its own. T-P6-526 asks it for its extra files too and drops its own count of the memory.
- A small file may pass a large one that does not fit, but not without end: the large one would then run last and make the suite longer. After a few times it goes next. This gets a row of its own.
- The sum of the peaks does not see what the runner itself and a step beside it hold. The reserve has to cover that.
- T-P6-587 lands first, by the coordinator's decision: it keeps runs from being ended for memory, T-P6-526 saves time.

## Note 2026-12-29 (obj-O2): the cli suite with 3 workers, measured by a16a6959638695214

| workers | counted, at most | held, at most | time |
| --- | --- | --- | --- |
| 4 | 15.5 GiB | 14.6 GiB | 1669 s |
| 3 | 12.7 GiB | 11.3 GiB | 2199 s |

- The two times are no clean comparison: the load differed, and the run with 4 reused 7 files. Processor time was about equal (4797 s and 4826 s).
- With 3 workers the memory is that of the processes (anon 11.0 of 12.3 GiB at the highest of 664 samples, shmem about zero). The peak is short: median 2.2 GiB, 90 % of the samples at 6.0 or less, fewer than 1 in 200 over 10. So a fixed number of 3 gives away room nearly all the time, and the rule by known peaks has something to win.
- The largest files alone: lean-wall 4829 MiB (new, T-P6-472), library-takes-no-part 4614, verdict 4562, axiom-audit 4308. Three add up to at most 13.7 GiB, all four to 17.9, over the limit of 16. With a sum of 12 GiB two of them run together, and never three.

## Note 2026-12-30 (obj-O7-rev-421): taken over, and what is different now

On the coordinator's order. The code of obj-O2 is ported onto T-P6-703 (`tsl/T-P6-587-on-703`).
- **`cli` has 8 files at a time in a landing** with this task. Without the rule its largest files would reach 26.9 GiB of 16, computed from the peaks in the records; with it 12.
- **`vitest.config.ts` does not change.** Its least number of files stays 4, and the rule for a vitest that nobody can steer goes down to 4 and not to 3. A change there ends every kept test result. In a gate nearly no file goes that way.
- **No measurement on a quiet machine any more.** The recorded memory of each file is what the rule uses. The first landing with it is read for the memory and the time of the suite of `cli`.
- **The text about a crash of TypeScript** (instruction 7) is the topmost commit. It changes files of `packages/front` and `packages/cli`, so it best lands with a round that changes them anyway.

### 2026-12-30T14:46Z · obj-O7-rev-421 · claimed → review
- **Did:** ported the code of obj-O2 onto T-P6-703 (`tsl/T-P6-587-on-703`): `scripts/lib/file-memory.mjs` says which files fit beside each other by the memory in their records, and `eachOf` starts by it. `cli` has 8 files at a time in a landing (`--wide`).
- **Checks:** 17 neighbouring test files, 773 rows, green below a gate process; the types of the tests are green.
- **Computed, not measured:** 12 GiB at most for `cli` with 8 files (26.9 without the rule), 2,045 s for 2,308 with 4 files.
- **Open:** the memory and the time of `cli` in the first landing with it. The 12 GiB are the test files alone; with the runner it can be 13.1. If the landing shows that, `WIDE_MEMORY` goes from 12 to 13.
- **Landing:** together with T-P6-703 or after it, never before. The topmost code commit, the message of a crashed TypeScript process, touches `packages/front` and `packages/cli`.

### 2026-12-30T15:07Z · obj-O1-rev-262 · review → done
- **Did:** read the three code commits, approved: which files fit beside each other (`file-memory.mjs`, `eachOf`), eight files at a time for cli in a landing, and the message of a TypeScript process that crashed.
- **Can a large file wait for ever?** No. After 20 that passed it nothing starts before it, the running ones end, and beside nothing any file fits. While nothing runs the answer is never "none".
- **A file without a record** counts as the largest known one, in the vitest that nobody can steer too. Many new files make a suite slower, not larger.
- **`eachOf` starts nothing after an error.** Its two uses in `scripts/test-record.mjs` have no rule for the memory and lose nothing.
- **Run by me on 850ce0d68, whose code commits this head has unchanged ("="):** 15 test files (`test-reuse*`, `test-record*`, `run-check*`, `gate-table`, `gates-on-the-repository`, `check-slots`, `front-doors`, both `ended-checker`), 677 of 677; `static-steps`, `guards`, `source-readers`, `source-rows`: 0.
- **Hand mutants by me on 0df7cfd3d, each red:** every file fits; a file alone does not fit; no end to the passing; an unknown file takes nothing; the peaks are not read; the vitest is not told. The 18 rows of the task are green without them.
- **Open, not a condition here:** that cli stays at 12 GiB with eight files, and its time, are computed and not measured. With the runner it may be up to 13.1, while the guard counts 12 for a wide suite (`WIDE_MEMORY`). The first landing with this change is read for it.
- **Lands with T-P6-703 or after it, never before.**
- **Not run:** `pnpm check`. Whole suites: in the gate.
- **Valid for:** c17775d73, and a move of it whose range-diff shows only "=".

### 2026-12-31T06:56Z · obj-O7 · the criteria that needed a quiet machine
- **Dropped, by the coordinator's decision of 2026-12-31:** the elapsed time of a cli suite beside one with 4 files and no rule at a like load. There is no quiet window, and the clock under load says nothing about the rule.
- **Memory, counted:** the cli suite of a landing at place 2 on 2026-12-31, 11.4 GiB at the most of the 13.6 that the criterion allows. I did not check that it ran every file of the suite.
- **Open:** a full check at 34 GiB at the most. The logs that are left at the landing places are of single suites and steps (the highest 11.4 GiB); I found none of a full check.
