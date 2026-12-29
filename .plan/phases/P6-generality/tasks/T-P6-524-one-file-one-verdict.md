---
id: T-P6-524
title: "A real red of one test file makes the daily check call the records of other files wrong"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-28T16:01Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - "scripts/lib/load-flakes.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "tests/support/reuse-repository.ts"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-524 — One file, one verdict

> **Filed 2026-12-28T16:01Z under PROTOCOL §16** by obj-O3-375 on the coordinator's order. Reviewer: a23725fad9c9aea9e.

## Goal
The daily check without reuse judges each record by the runs of its own file. What was red in other files does not matter.

## Why
The check of c7b8a4ebf (2026-12-28, 15:42 to 16:57, load 75 to 95) compared 952 records and called two wrong, so the reuse is off on the whole machine: `packages/drt/test/endless-cases.test.ts` and `packages/drt/test/starved-worker.test.ts`. Both were red under load and green again alone with the counts of their records.

A load flake is excused only when `rerunLoadFlakes` explains EVERY failure of the check. Here 8 files had failed, more than the 6 it runs again at most (`nothing was re-run: 8 files failed, more than 6`), and one of them was really red. So nothing was excused, although `settle` then ran the two files alone itself, and they were green.

## The two records miss nothing that explains the red
- `endless-cases`: traced again on c7b8a4ebf, it reads exactly the 254 paths and the folder of its record from cd25a3687.
- `starved-worker`: it reads all of its 239 paths, and in the new run the places where `cat` is looked for. The watcher in `packages/drt/src/helper-watch.ts` starts `cat` only when the process ends before a helper was taken off its list, so it is a matter of a moment at the end of a run. `/usr/bin/cat` is of October, and none of the other places has one. It cannot have made the test red.

## Known limit of the records: a path that is taken only sometimes
A record lists what the file read in the run that made it. What it reads only sometimes is on the list only when it did so then. `starved-worker` is the example: the places of `cat` are missing in its record, because no helper was left on the list of the watcher when that run ended. A change of such an input is not seen until the daily check, or until a run took that path. This task does not repair it.

## Mutants
Not run, refused by the safety check. The evidence is the rows, and that the rows for the new behaviour are red with the old code; the reviewer checks by reading that each condition has a row that fails without it.

## Instructions
A file that was red is no difference when all of this holds; else the reuse goes off as before:
1. a test of it was red, and the load was above the guard of the queue all the time that its tests ran; an unknown load or time is no such load. The log names the lowest load;
2. alone, on the same tree, it is green at the first try, with the counts of its record.
3. no file of the tree was edited since the check began, also none of the plan: an edit can repair what the record missed.

A file whose `beforeAll` runs into its time limit has no red test, so its time is unknown and it still switches the reuse off, though it is a usual form of a load flake. That is the safe side.

A file that was green with other counts, or did not run, is a difference as before. The check stays red for a red test in any case.

## Acceptance criteria
- [x] A row for each condition, and one with two files of which one record is wrong
- [x] The first of them is red with the old code
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T16:47Z · obj-O3-375 · claimed → review
- Did: `settle` and `resultsOf` in `scripts/lib/test-reuse.mjs`; `loadOfFile` exported and `editedSince` told what does not count, in `scripts/lib/load-flakes.mjs`; the rule in PROTOCOL §9.2; 16 rows in `tests/test-reuse.test.ts`.
- Acceptance, on the code of cae72b830: `test-reuse` 56, `load-flakes` 38, `test-reuse-commands` 10, `test-reuse-during` 18, `test-reuse-changes` 21, `test-tree-purity` 36, all green. With the old `test-reuse.mjs` the three rows for the new behaviour were red. The conditions that came with the review only switch the reuse off, as the old code did.
- Probes: no mutant, refused by the safety check. The reviewer checked by reading that each condition has a row that fails without it.
- Regenerated artifacts: none
- Flakes: none
- Open: the known limit above; a file red outside its tests, or on a calm machine, still switches the reuse off; the limit of 6 files, a line under O3.
- Next: this lands before T-P6-479. That one changes every key, so all files run once more then.

### 2026-12-28T16:48Z · a091-successor · review → done
- Verdict: APPROVED, code cae72b830; on this branch `scripts` and `tests` are the same (`git diff` is empty). It holds for a rebase with the same content.
- Why the rule is sound: an input that the record missed is still there when the file runs alone again, so that run is red and the reuse goes off. What only the shared worker causes stays visible, because the check stays red for a red test.
- Each condition has a row that fails without it, checked by reading: there and red; the times only with a red test; the load at exactly 24, unknown, or calm in one sample; red alone, also outside the tests with the counts of the record; a second try; other counts; an edited source and an edited plan document.
- Repaired on request: the same tree was claimed and not checked; "in every sample" and "green alone" had no row of their own; `loadOfFile` was written twice; `.plan/PROTOCOL.md` was not in `touches`.
- **I ran nothing**, no test and no mutant; the runs are the author's, in the entry above.
- Known limits, on the safe side: a file red outside its tests, as by a `beforeAll` that runs into its limit, or on a calm machine, still switches the reuse off. The sentence in PROTOCOL §9.2 does not name the condition that no file was edited; the code asks for it.
- Open: `pnpm check`, deferred to the sentinel (PROTOCOL §9.2).

### 2026-12-29T18:45Z · obj-O3 (a091-successor-2) · done → done, the hand mutants
- **Allowed by the user** on 2026-12-29 at about 18:35, passed on by the coordinator: these in a work folder of their own, only this task's files, no other program touched.
- **18 mutants** of the conditions in `scripts/lib/load-flakes.mjs` and `scripts/lib/test-reuse.mjs`, one at a time, at a189cd93c: 18 killed, 0 errors, the worktree unchanged after them. One, "a file that is gone is no edit" in `editedSince`, lived first, because a filter on the names of the rows had left out its row; with the whole of `tests/load-flakes.test.ts` it is killed. No row was needed.
- **Left out, equal in effect:** `lowest !== null` taken out alone, `startTime !== undefined`, and the check for a finite number in `loadsDuring`.
