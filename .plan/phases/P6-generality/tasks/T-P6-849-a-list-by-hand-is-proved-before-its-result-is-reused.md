---
id: T-P6-849
title: "A list by hand is proved before its result is reused, not when it is made"
phase: P6
lane: process
status: in-progress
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

- [ ] A row: a reader of today does not take "not proved" for green
- [ ] A row: of two that want the same proof no half-written one counts
- [ ] A row: a red proof leaves no key for anybody and names who made the first result; `main` is red for it
- [ ] The minutes that the check of `main` gains or loses
- [ ] The count of a day, clock and processor apart


## Handoff log
