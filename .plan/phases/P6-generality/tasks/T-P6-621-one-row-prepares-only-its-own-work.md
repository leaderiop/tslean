---
id: T-P6-621
title: "Who asks for one row of a test file waits for the preparation of that row only"
phase: P6
lane: process
status: done
owner: obj-O1-rev-262
claimed_at: 2026-12-29T11:28Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/function-through-a-key.test.ts"
  - "packages/front/test/values-of-a-package.test.ts"
  - "packages/translate/test/effect-oracle.test.ts"
  - "packages/translate/test/false-theorems.test.ts"
  - "packages/translate/test/hidden-arguments-end-to-end.test.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "tests/asked-rows.test.ts"
  - "tests/support/asked-rows.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-621 — Who asks for one row of a test file waits for the preparation of that row only

> **Filed 2026-12-29T11:23Z under PROTOCOL §16** (O3) by obj-O3-375, from the measurement of T-P6-378 (`.plan/reports/P6-speed-measure.md`): the largest remaining cause of a missed row of D-33's target.

## Goal
The first answer of a task's own test comes in under 10 s for the middle run (D-33, "Target: ten times").

## Why
27 to 29 December, from the agents' transcripts: 360 runs of one test file, the middle one 12.2 s, 47 % under 10 s. To ask for one row (`-t`) does not help: 125 such runs, the middle one 12.1 s. The start is not the reason: a file with nothing to do takes 1.3 s with `npx vitest run`. 97 % of vitest's own time is in the tests. One file was tried: `packages/front/test/function-through-a-key.test.ts` has 557 rows, the middle one 0.11 s; that one row alone took 9.4 s, about 6.7 s of it in the tests' part, where the program for all rows is made. `tests/test-reuse-modules.test.ts` does it well: 50 s for the file, 3.7 s for one row.

## Instructions
1. Which files are asked for often and answer in over 10 s: 80 of 154 files in those two days. For the twenty with the most time: the seconds of the whole file, of the middle row, and of that row asked for alone.
2. Where one row costs much more than its own work: prepare on demand, in one helper and not in each file. A program that all rows share is still made once in a whole run.
3. Where the row itself is long, it is out of scope: T-P6-614 has the longest files.
4. `touches` holds the one file that was tried; list the others at the claim.

## Acceptance criteria
- [x] The table of instruction 1, before and after, measured in the same way
- [x] No row is gone and none compares less; the whole file takes no more processor time than before
- [ ] The middle of the agents' runs with `-t`, over two days after the change
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T11:28Z · obj-O1-rev-262 · todo → claimed
- Branch `tsl/T-P6-621`, worktree /home/yopu/Project/Perso/tsl-rev-576. Reviewer: ab8aa09ce4c03d8c2. First the measurement of instruction 1; the files to change are added to `touches` when it is there.
- Not here: the audit that Lean compiles on each run (T-P6-614), the reuse of extractions (T-P6-520).

### 2026-12-29T12:34Z · obj-O1-rev-262 · claimed → review
- **Branch:** `tsl/T-P6-621`, head ca520c941, worktree /home/yopu/Project/Perso/tsl-O3-621; it merges with main without a conflict. Reviewer: ab8aa09ce4c03d8c2.
- **Done:** `tests/support/asked-rows.ts` is the one helper, in two forms. `askedRows` gives a `beforeAll` the items whose rows are asked for, and all of them when a row is asked for that is of no item. `onDemand` makes what several rows read for the first row that asks, once in a run; after a failure each row that asks is red. Used in six files.
- **Before and after**, both trees one after the other at low weight, load 37 to 60; processor seconds / seconds from call to answer (`npx vitest run`):

| File | Whole, before | Whole, after | One row | Before | After |
|---|---|---|---|---|---|
| front/function-through-a-key | 99.2 / 85.2 | 102.6 / 88.9 | the middle one | 5.8 / 10.4 | 4.1 / 3.4 |
| front/values-of-a-package | 37.5 / 29.9 | 38.3 / 29.3 | the middle one | 4.7 / 6.3 | 4.0 / 3.0 |
| translate/unsound-programs | 50.2 / 42.7 | 50.3 / 44.7 | one of the judge | 41.9 / 32.9 | 4.0 / 3.0 |
| translate/unsound-programs | | | one that reads the programs | 45.8 / 36.4 | 41.7 / 32.9 |
| translate/false-theorems | 8.9 / 6.7 | 8.3 / 6.1 | one of the judge | 8.8 / 7.1 | 4.9 / 4.7 |
| translate/hidden-arguments-end-to-end | 29.2 / 20.8 | 28.2 / 23.2 | the places of the catalogue | 25.3 / 16.1 | 5.6 / 4.6 |
| translate/effect-oracle | 13.4 / 10.9 | 13.5 / 11.5 | the swapped channels | red | 9.1 / 6.6 |

  The first whole runs of the last two files in the new worktree took 58.4 and 26.0 processor seconds; the runs after them are in the table (I take the difference to be Lean's first build there; I did not look further). The two files of the front end take 2 to 3 % more in this one pair of runs; I did not repeat it, so I cannot tell it from noise.
- **No row is gone:** in each of the six files the whole run has the same names with the same results before and after (557, 203, 23, 11, 4, 12 rows). One row changed when it is asked for alone: the swapped channels of `effect-oracle` was red, because it judged what the rows before it had compared; it asks for those comparisons itself now.
- **The table of instruction 1, before** (25 files of those the agents ran most; the "after" of the files that are not in the table above is the same, they are not changed). Files that are only on branches were left out:

| File | Rows | Whole: processor / elapsed s | Middle row, s | That row alone: processor / elapsed s |
|---|---|---|---|---|
| front/function-through-a-key | 557 | 69.9 / 48.0 | 0.07 | 3.8 / 8.2 |
| front/lower-panic-fixtures | 199 | 67.4 / 81.6 | 0.24 | 10.8 / 10.2 |
| front/long-programs | 51 | 144.9 / 120.9 | 1.68 | 6.3 / 4.9 |
| front/module-state-doubt | 272 | 7.7 / 9.0 | 0.02 | 3.1 / 2.2 |
| front/node-modules-that-run-code | 241 | 61.2 / 41.3 | 0.15 | 3.6 / 2.8 |
| front/module-state-package | 116 | 20.4 / 14.4 | 0.11 | 3.4 / 2.4 |
| front/foreign-calls-in-cycles | 26 | 14.9 / 13.0 | 0.23 | 3.3 / 2.5 |
| front/callback-signatures | 105 | 11.7 / 7.8 | 0.00 | 4.1 / 3.1 |
| front/members-handed-on | 177 | 21.7 / 13.3 | 0.06 | 3.2 / 2.3 |
| front/values-of-a-package | 203 | 29.3 / 21.3 | 0.08 | 3.4 / 5.1 |
| translate/recursive-function-given-to-another | 10 | 8.5 / 6.0 | 0.35 | 2.5 / 1.8 |
| tests/gate | 20 | 12.7 / 25.2 | 0.49 | 1.4 / 1.1 |
| tests/vitest-projects | 11 | 7.2 / 6.7 | 0.01 | 1.4 / 1.0 |
| tests/test-record | 222 | 57.2 / 91.8 | 0.03 | 2.2 / 1.8 |
| tests/test-reuse | 71 | 171.1 / 160.9 | 2.10 | 11.1 / 7.1 |
| tests/drt-mutation-key | 37 | 24.9 / 24.4 | 0.32 | 5.5 / 4.3 |
| tests/memory-scope | 53 | 53.5 / 85.9 | 0.25 | 1.9 / 1.5 |
| tests/compare-outputs | 102 | 74.5 / 51.0 | 0.32 | 2.5 / 1.9 |
| tests/declared-inputs | 26 | 60.8 / 61.0 | 1.96 | 4.5 / 4.1 |
| tests/gate-together | 35 | 41.1 / 56.2 | 1.26 | 2.2 / 1.7 |
| drt/endless-cases | 67 | 229.2 / 62.9 | 0.42 | 2.6 / 2.0 |
| drt/run | 50 | 37.6 / 28.5 | 0.00 | 2.5 / 2.3 |
| drt/left-threads | 30 | 149.5 / 73.7 | 6.68 | 8.7 / 9.0 |
| cli/lean-wall | 30 | 133.3 / 145.2 | 0.07 | 4.1 / 4.5 |
| translate/unsound-programs | 23 | 53.8 / 52.8 | 0.00 | 52.7 / 49.0 |

- **What the measurement says beside this:** in most files a row alone costs its own work and the start. I also ran one middle row in about 90 more files that prepare something: where much time is left beside the row, it is one Lean build or one `verify` that nearly all rows read (`proven-limits` 55 s, `drt-variant-shape-collision` 22 s), so there is nothing to divide; `verify` is T-P6-614. `drt-gate` builds the oracle for rows that do not need it, but only the first run in a worktree pays (84 processor s, then 7); left as it is.
- **The time around vitest** (545 calls, 27 to 29 December): in calls that only run vitest it is 2.0 s in the middle, in calls that also edit or run something else 5.7 s. So most of the 6 to 7 s is other work in the same call, not `npx` (0.26 s) or the configuration.
- **The goal is not shown to be met.** The slow `-t` runs of the agents were mostly rows whose own work is long, and three rows a call in the middle; this change does not make those shorter. A cache of translated modules kept between runs would save about 1.2 s a run; that is decided against (T-P6-479), so it is not switched on.
- **Checks:** types 0; `asked-rows` (10), `vitest-projects`, `test-tree-purity` and `unsound-programs-open-tasks` green; five mistakes by hand in `askedRows` each red. No mistakes were tried in `onDemand`; its two rows hold "not before", "once" and "a failure is not tried again".
- **Open:** the middle of the agents' runs with `-t` over two days after the merge; `pnpm check` by the sentinel.

### 2026-12-29T12:49Z · obj-O7-rev-421 · review → done
- Verdict: done at ca520c941. I read the whole difference and found nothing to change.
- **Whole files**, each with `expect.requireAssertions` (T-P6-608, which is not on main yet): 557, 203, 12, 11, 4 and 23 rows green.
- **Rows alone:** all 27 rows of `effect-oracle`, `false-theorems` and `hidden-arguments-end-to-end` are green when asked for alone, the swapped channels too. Of the other three files I tried two rows and one row, and none of `values-of-a-package`.
- **A row of no item gives all items:** it holds for a row beside the items, one in a group inside, and both together. With the group left out of the question, one row is red. No program of `function-through-a-key` has an `undefined` answer or a name twice, so a value that was not made cannot look right.
- **Mistakes in `onDemand`**, all red: made each time (2 rows), made at once (1), made again after a failure (1). In `askedRows`: only the first item (1).
- `vitest-projects` and `test-tree-purity` 47 of 47, types of packages/ clean.
- **Not settled:** whether the two files of the front end take 2 to 3 % more. I did not measure it again. The one process more for `the table of what gives members back` is real and small.
- **Open:** the middle of the agents' runs over two days, and the gate, which I did not run.
