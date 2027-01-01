---
id: T-P6-822
title: "Dear tests look at each file once"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T11:28Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "stryker.config.vitest.mjs"
  - "tests/stryker-lean-skip.test.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "scripts/lib/gate-rules.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-822 — Dear tests look at each file once

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator. Reviewer: a868d9042a7000864. The keys, its second part until 2027-01-01T11:30Z, are T-P6-823.

## Goal

The dear tests that walk over the imports of other tests cost only what their rows need.

## Why

In 24 hours 2,481 runs of test files without a key took about 178,000 s. `stryker-lean-skip` ran 89 times with 15,609 s, `lean-wall` 74 times with 15,930 s, `recorded-tsir-faults` 89 times with 12,271 s, `lean-wall-reach` 62 times with 6,691 s, the `helper-ends` of the CLI 52 times with 3,013 s.

## Plan

1. `stryker.config.vitest.mjs` walks the imports of the spawning tests only when asked, for one package, and looks at each file once. `translate-front-free-guard` does so too. The run that `stryker-lean-skip` starts has settings of its own.

No row is dropped, and no limit is raised.

## Acceptance

- [x] `stryker-lean-skip` and `translate-front-free-guard`: time under the tracer before and after; rows that count the looks and compare the sets with those of a walk for each test alone

## Handoff log

### 2027-01-01T11:28Z · a091-successor-2 · to review
- **Did:** the walk over the imports looks at each file once for a package, and only when asked. Before, each of the spawning tests walked alone when the settings were loaded, in this process and in each run that the test starts. The front-free guard has the same repair.
- **Branch:** tsl/O3-stryker-lean-skip.
- **Time under the tracer, at a load of 30 to 60:** `stryker-lean-skip` 165 s before, 14 s after, with one row more. The guard: 55 s, the median of the day, before; 2.5 to 5 s after.
- **Key:** `stryker-lean-skip` has one now, without a waiver. The run that it starts had the settings of the repository; with settings of its own its record no longer says that it lists the processes.
- **The sets** of all six packages are those of the old form, compared once with the old file itself: 329 for translate, 1 for drt, none for the others.
- **New rows:** each file is looked at once (both tests), and the set of each package is that of a walk for each test alone. Three mutants are killed: no memory in the settings, no memory in the guard, and walks that share what they have seen.
- **9c2c5a00e, a second commit:** the row that compares the walks stands in `SOURCE_ROWS`, since tests/source-rows-guard was red in the gate without it. Green after it: source-rows-guard, gate-table, both files of this task (145 tests), and `check-gate-readers --any`.

### 2027-01-01T11:36Z · obj-O1-rev-430 · review → done (code head ded12e16c, on main f9be713ca)
- **Read:** both commits. They are the same on main as on the branch (range-diff): a97bcce79 is ecf034b0c, 9c2c5a00e is ded12e16c. No finding.
- **The sets, compared by me too:** `mutationRunOf` of the old file and of the new one are equal for cli, drt, front, smt, translate, tsir, an unknown package and no package.
- **Run by me at a97bcce79:** both test files, 25 of 25, without the tracer; static-steps, 60-typecheck-packages and 61-typecheck-tests, green. Mutant of mine: with an empty `TSL_LEAN_PROBE` in the run that `stryker-lean-skip` starts, its row is red, since both probe tests pass there. So the run with settings of its own still proves what it did.
- **Not run by me:** the two files under the tracer, so the times before and after and the new key are the author's; his three mutants; anything for the second commit, which I only read.
- **Gate of landing place 1 on ded12e16c, 12:33:34 to 12:36:11, as the place reported it:** 11 checks green, among them script-tests (27 files run, 26 reused, 133 s, 280 s of processor time), guards, source-rows, source-readers, static-steps, data-readers and gate-readers. Front, cli, translate and drt were not asked for and did not run. One red before, on the first commit alone: the row missing in `SOURCE_ROWS`, which the second commit adds.
- **Open:** none here; the keys are T-P6-823.
