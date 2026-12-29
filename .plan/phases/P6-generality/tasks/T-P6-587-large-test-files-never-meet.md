---
id: T-P6-587
title: "A test file starts only when its known memory fits beside those that run, so the large ones never meet"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-29T00:15Z
size: M
priority: normal
depends_on: [T-P6-479, T-P6-583]
human_gate: null
touches:
  - "scripts/check-steps/README.md"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/test-reuse.test.ts"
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

## Acceptance criteria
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
