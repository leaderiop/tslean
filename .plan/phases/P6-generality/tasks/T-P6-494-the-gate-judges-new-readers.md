---
id: T-P6-494
title: "A new test that reads a data file has no record when the gate asks, so the gate is green and the full check red"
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
  - "scripts/check-gate-readers.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/run-check.mjs"
  - "scripts/hand-mutants.mjs"
  - "tests/gate.test.ts"
  - "tests/gate-readers.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-494 — The gate judges the readers that its own suites have just measured

> **Filed 2026-12-28T10:00Z under PROTOCOL §16** by obj-O1-rev-262, on the coordinator's order, a slice of O3. A gap of T-P6-480.

## Goal
A branch that brings a new test which reads a data file is red in its own gate when no rule chooses that test, not only in the full check after the merge.

## Why
The gate of T-P6-477, 480, 482 and 483 was green. The full check of the same code was red: `tests/gate-readers.test.ts` and `tests/long-run-options.test.ts` read `stryker.config.gate.mjs`, and no row of `DATA_READERS` named them (repaired on main by b3f62088c).

`scripts/check-gate-readers.mjs` compares the rules with the records of what each test reads. The first record of a new test is made in the gate's own suites, so a check beside or before them has nothing to compare. It counts the tests without a record, does not name them, and is green.

## Instructions
1. The row first: a branch with a new test that reads a data file and that no rule names. Its gate must be red.
2. In the gate the check runs last, after every suite that can make a record, and only then is the gate green.
3. It names each changed or new test file that has no record. A new one that can have a record and has none is red. One that can have none is named with its reason and is not red.
4. It must not judge by the records of another tree. A gate whose verdicts are all known already must give the same answer again.

## Acceptance criteria
- [ ] The new test of instruction 1 turns the gate red, and the message names the test, the file and the row to change
- [ ] With the row added the same gate is green
- [ ] A new test that can have a record and has none turns the gate red by name; one that can have none does not
- [ ] The gate of a branch that brings no test gets no longer than the check itself takes

## Handoff notes
