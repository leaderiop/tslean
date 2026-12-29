---
id: T-P6-599
title: "A test that is on main or on a branch and not in the joined tree makes the gate red"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/check-lost-tests.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/gate-together.mjs"
  - "tests/check-lost-tests.test.ts"
  - "tests/gate-table.test.ts"
  - ".plan/PROTOCOL.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-599 — No test is lost in a join

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order (objective O3).

## Goal
A test file, or rows of one, that a merge or a rebase drops is named by the gate before any suite runs.

## Why
In the first stack of gate B a helper that resolved conflicts of imports cut three test files of the translator to a few lines: `array-sort`, `array-to-sorted` and `constant-long-text`, 817 lines, in the commit of T-P6-555 (f48b74f2e). Types and the lists of tests stayed green. It was seen by chance: a list of recordings had no reader any more.

## Instructions
1. Compare the test files of the joined tree with those of main and of each branch: which files there are, how many rows (`it(`, `test(`, and their `.each`, `.skipIf` and the like) and how many lines each has. Read them from git; start no test and no vitest.
2. Red: a file is missing, or has fewer rows than on main or on a branch, or lost a large part of its lines (measure over the landings of the last weeks which bound gives no false alarm, and write it here).
3. A commit that removes tests on purpose says so with a line `Removes-tests: <file>`, and that file is not judged against what stood before that commit. A renamed file is not a lost one.
4. A branch can arrive with the loss already in it, as here, where the stack was the branch. So the comparison with main counts for itself.
5. Write in PROTOCOL §9.2 how a removal is named.

## Acceptance criteria
- [ ] A row with the case above: three files cut by 817 lines, once by the join and once already on the branch; both are red and name the files.
- [ ] Rows for a removed file, removed rows, a rename, and a removal that a commit names.
- [ ] The false alarms over the landings of the last weeks, counted; the cost is a few seconds.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
