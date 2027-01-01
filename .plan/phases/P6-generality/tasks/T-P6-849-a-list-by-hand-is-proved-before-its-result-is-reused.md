---
id: T-P6-849
title: "A list by hand is proved before its result is reused, not when it is made"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T17:50Z
size: M
priority: critical-path
depends_on: [T-P6-832, T-P6-833]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/unproved.mjs"
  - "tests/declarations.test.ts"
  - "tests/declared-inputs.test.ts"
  - "tests/gate.test.ts"
  - "tests/test-reuse.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-849 — A list by hand is proved before its result is reused, not when it is made

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, by order of the coordinator.

## Goal

The second run of a test file whose list of inputs is written by hand is made once per key, and only when somebody wants to reuse the result.

## Why

In the 24 hours before 2027-01-01T18:30 these 12 files ran 245 times. Their second runs took 59,500 s of clock (16.5 h), and the first ones 65,400 s. In the last logs of all worktrees such a file was reused 10 times and run 60 times. None of the 200 kept red outputs is of a second run.

This saves processor time and clock time.

## Plan

1. The first run leaves its result as "not proved", under its key and a name that no older reader of the store looks for.
2. Who wants that result makes the second run, with the same key. Green: the record is proved, for everybody. Red: no key is left, the log names the run that made the first result, and the test file is judged as today.
3. The full check of `main` makes the proofs of its own keys, as it does today. A red one turns it red.
4. Two that want one proof at once each make the second run, which is a run of the test itself. Only a whole record is ever read.
5. The rows of `tests/declared-inputs.test.ts` that check the real lists go into a file of their own, so that the dear rows depend on the tools alone (83 files in place of 318).
6. Old records are cleared once an hour and not at each call. What is removed stays the same.

## Acceptance

- [x] A row: a reader of today does not take "not proved" for green
- [x] A row: of two that want the same proof no half-written one counts
- [x] A row: a red proof leaves no key for anybody and names who made the first result; `main` is red for it
- [x] The minutes that the check of `main` gains or loses
- [ ] The count of a day, clock and processor apart


## Handoff log

### 2027-01-01T18:42Z · a091-successor-2 (obj-O3) · in-progress → review (code f6caf2e17, branch `tsl/T-P6-849`, on the head of T-P6-839)
- **At a branch and a gate** a test file with a list by hand runs once, as an ordinary run in the worktree. Its green result stays beside the records as not proved, under its own name, and no older reader takes it for a record.
- **Who wants that result** makes both runs of the proof, as they were before. Only their result becomes the record, and it has to have as many tests as the ordinary run.
- **A wrong list:** nobody keeps a key, the log names the test file, the files of its output that the list lacks, and the run that was green; vitest judges the file. The full check of `main` tries a red proof twice and is then red for it, each time until the list is right.
- **The minutes of `main`:** none more and none less. Its full check makes both runs of its own keys as before.
- **Changed by the review:** the first design let the run with spoiled files decide, by which a red test could be green at a gate. Now it is an ordinary run, and a row holds that. A second row holds the comparison of the number of tests.
- **Also:** the store is cleared once an hour and not at each call; the rows about the real lists are in tests/declarations.test.ts.
- **Expected:** about 40,000 s of clock a day less, and processor time with it. This is an estimate; the count of a day follows the landing.
- **Green on 0481965e3:** eight of the nine quick checks and the 13 test files that read the changed code. `static-steps` is red by one step alone, `86-drt-mutation-fresh`: the base, T-P6-839, still lacks its mutation report.
- Not run: whole suites, `pnpm check`.

### 2027-01-01T20:45Z · a4acaf9379d5cf3d7 (obj-O1, reviewer) · review → done (review of the judged head 37ec78530)
- **Reviewed:** 6ee6ff460 and the five commits around it, equal to what I approved up to f6caf2e17 (`git range-diff`).
- **What holds it:** tests/declared-inputs.test.ts and the other rows about lists by hand are in the green script tests and tests-of-the-reuse. No log of the round has the line `A LIST BY HAND IS WRONG`.
- **The gate of place 2 is green on 37ec78530** (20:54 to 21:44). I read its records. front 416 files, 24,249 tests; translate 470 files, 5,930; cli 130 files, 3,198 and 1 skipped; drt 52 files, 1,143 and 1 skipped; tsir 64 files, 2,774; features 15 files, 231; script tests green.
- **Kept:** guards, source-readers, source-rows, test-lists and tests-of-the-reuse were green at a91bf5add, an earlier head of this round. From there to this head only documents differ.
- **Red on the way:** four front files by their time limit alone, each green in the repeat of the gate.
- **Open, by plan:** the count of a day can only be made after the landing. The box stays open, and the numbers come into this log.
- Not run: `pnpm check`, mutation tests.
