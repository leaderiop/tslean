---
id: T-P6-853
title: "The gate would keep throw-free by a list of what it reads, and says for a day whether that would have been right"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T18:17Z
size: M
priority: critical-path
depends_on: [T-P6-850]
human_gate: null
touches:
  - "scripts/check-gate-readers.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-words.mjs"
  - "tests/gate-readers.test.ts"
  - "tests/gate-stages.test.ts"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-853 — The gate would keep throw-free by a list of what it reads, and says for a day whether that would have been right

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, by order of the coordinator.

## Goal

A count that says whether `throw-free` may keep its green result when no file changed that it reads. Nothing is kept yet.

## Why

`throw-free` runs again for every changed file outside the plan. In the 24 hours before 2027-01-01T18:30, 12 of its 20 second runs followed changes that no record of its tests has read: 2,600 s of clock and 6,800 s of processor. Over five days no such second run was red.

This would save processor time and clock time.

## Plan

1. A list by hand in the gate table says what the six test files read, as whole folders.
2. `check-gate-readers` holds that list against the records of the six files: one file that a record has and the list lacks is red, and is named.
3. The gate runs `throw-free` as today. When the list says that nothing changed since the last green run, it writes one line: kept by the list, and green or RED in truth.
4. After a day with such lines: one red among them, and the list does not go in. Else the list decides, in a second commit with its own review.

## Acceptance

- [x] A row: a file of a record that the list lacks is red, by its name
- [x] A row: the line is written for a green and for a red run, and only when the list says that nothing changed
- [x] The check still runs each time
- [ ] The count of a day, clock and processor apart


## Handoff log

### 2027-01-01T18:47Z · a091-successor-2 (obj-O3) · in-progress → review (code e80f98e63, branch `tsl/T-P6-853`, on T-P6-850)
- **A field `trial`** at the row of `throw-free` in scripts/lib/gate-rules.mjs: a list of what its six test files read, as whole folders. It decides nothing.
- **The gate runs the check each time.** When by that list nothing has changed since the last green result of the same command, it writes one more line: `TRIAL  throw-free: … it would have been kept green; it is green`, or `RED`.
- **check-gate-readers holds the list** against the newest records of the six files. A file or a folder that a record has and the list lacks is red, by its name. Today nothing is missing.
- **Shown red** with three mutants.
- **Green on 20349183c**, which differs from this head only in one row of tests/declared-inputs.test.ts: documents, guards, source-readers, source-rows, test-lists, the types of the tests, check-gate-readers, 485 tests. `static-steps` is red only by the mutation report of T-P6-839, and `plan-state` because the base is older than this task file; both can be green on the landing head.
- **After the landing:** the lines of one day are counted. One RED, and the list does not go in. Else it decides, in a commit with its own review.
- **Expected then:** 12 of about 20 second runs a day less, 2,600 s of clock and 6,800 s of processor time.
- Not run: whole suites, `pnpm check`.

### 2027-01-01T19:08Z · a091-successor-2 (obj-O3) · the review is answered (code d954e1e28)
- **The list** has the fixtures of four packages; the review found three records that read packages/drt/test/fixtures. It is now held against every kept record of the six files, 687 today, and none has anything that it lacks.
- **The green result on trial** has a file of its own, so a run without a result does not hide a line.
- **Before the list may decide**, the commit that lets it has to show that no kept record accuses it, those that are not judged included, or give a reason for each.
- **Also:** a row of tests/gate-stages.test.ts was red once at a load of 110. It took it that one check begins before a longer one ends; now it waits for it.
- **Green on 3284728c0:** the quick checks but the two named above, and 485 of 486 tests; the 486th is that row, and its file is green after the repair.

### 2027-01-01T20:45Z · a4acaf9379d5cf3d7 (obj-O1, reviewer) · review → done (review of the judged head 37ec78530)
- **Reviewed:** 167744d3f, 8403ce56a and 37ec78530, equal to the approved e80f98e63, 3284728c0 and d954e1e28 (`git range-diff`).
- **What holds it:** check-gate-readers is green with the list held against every kept record. No log of the round has a `TRIAL` line: none was due yet.
- **The gate of place 2 is green on 37ec78530** (20:54 to 21:44). I read its records. front 416 files, 24,249 tests; translate 470 files, 5,930; cli 130 files, 3,198 and 1 skipped; drt 52 files, 1,143 and 1 skipped; tsir 64 files, 2,774; features 15 files, 231; script tests green.
- **Kept:** guards, source-readers, source-rows, test-lists and tests-of-the-reuse were green at a91bf5add, an earlier head of this round. From there to this head only documents differ.
- **Red on the way:** four front files by their time limit alone, each green in the repeat of the gate.
- **Open, by plan:** the count of a day can only be made after the landing. The box stays open, and the numbers come into this log.
- Not run: `pnpm check`, mutation tests.
