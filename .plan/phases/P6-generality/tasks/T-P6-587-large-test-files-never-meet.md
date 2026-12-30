---
id: T-P6-587
title: "A test file starts only when its known memory fits beside those that run, so the large ones never meet"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T00:15Z
size: M
priority: critical-path
depends_on: [T-P6-479, T-P6-583]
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
  - "tests/vitest-projects.test.ts"
  - "vitest.config.ts"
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
