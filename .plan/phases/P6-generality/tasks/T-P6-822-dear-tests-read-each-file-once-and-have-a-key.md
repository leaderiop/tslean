---
id: T-P6-822
title: "Dear tests read each file once, and have a key where the machine cannot change their result"
phase: P6
lane: process
status: claimed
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
  - "tests/recorded-tsir-faults.test.ts"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-822 — Dear tests read each file once, and have a key where the machine cannot change their result

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator. Reviewer: a868d9042a7000864. Part 1 lands alone; part 2 follows.

## Goal

The dear tests without a key cost only what their rows need, and run again only when something changed that can change their result.

## Why

In 24 hours 2,481 runs of test files without a key took about 178,000 s. `stryker-lean-skip` ran 89 times with 15,609 s, `lean-wall` 74 times with 15,930 s, `recorded-tsir-faults` 89 times with 12,271 s, `lean-wall-reach` 62 times with 6,691 s, the `helper-ends` of the CLI 52 times with 3,013 s.

## Plan

1. `stryker.config.vitest.mjs` walks the imports of the spawning tests only when asked, for one package, and looks at each file once. `translate-front-free-guard` does so too. The run that `stryker-lean-skip` starts has settings of its own.
2. A key for `recorded-tsir-faults` and the `helper-ends` of the CLI, by a waiver only where the program that asks is named and a row shows that two different answers give the same result.
3. `lean-wall` and `lean-wall-reach` are about safety. Their result depends on the machine: kernel, the program of the wall, limits. These belong in the key, or the file keeps running each time. If a fuller disk can turn a row red, there is no waiver. On the branch of T-P6-575, or after it has landed.

No row is dropped, and no limit is raised.

## Acceptance

- [ ] `stryker-lean-skip` and `translate-front-free-guard`: time under the tracer before and after; rows that count the looks and compare the sets with those of a walk for each test alone
- [ ] Each waiver: the program that asks, and a row with two answers
- [ ] The two tests of the wall: what of the machine is in their key, or why they keep running
- [ ] Price a day before and after, in the handoff
- [ ] A second count three days after the landing

## Handoff log

### 2027-01-01T11:28Z · a091-successor-2 · part 1, to review
- **Did:** the walk over the imports looks at each file once for a package, and only when asked. Before, each of the spawning tests walked alone when the settings were loaded, in this process and in each run that the test starts. The front-free guard has the same repair.
- **Branch:** tsl/O3-stryker-lean-skip.
- **Time under the tracer, at a load of 30 to 60:** `stryker-lean-skip` 165 s before, 14 s after, with one row more. The guard: 55 s, the median of the day, before; 2.5 to 5 s after.
- **Key:** `stryker-lean-skip` has one now, without a waiver. The run that it starts had the settings of the repository; with settings of its own its record no longer says that it lists the processes.
- **The sets** of all six packages are those of the old form, compared once with the old file itself: 329 for translate, 1 for drt, none for the others.
- **New rows:** each file is looked at once (both tests), and the set of each package is that of a walk for each test alone. Three mutants are killed: no memory in the settings, no memory in the guard, and walks that share what they have seen.
