---
id: T-P6-815
title: "A new name in a list of the gate runs only the tests that read the list"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2027-01-01T09:12Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-words.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-paths.mjs"
  - "scripts/lib/gate-rebase.mjs"
  - "scripts/lib/made-record.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/support/gate-world.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/made-record.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "tests/declared-inputs.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/vitest-projects.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-815 — A new name in a list of the gate runs only the tests that read the list

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator.

## Goal

A change of a list in `scripts/lib/gate-rules.mjs` no longer runs the test files that never use that list.

## Why

The step script-tests took 5,573 s of processor time in the round of 2027-01-01 09:24 and 1,949 s in the one before. Two lines had been added to lists of `gate-rules.mjs`, and with that the dearest files of the step ran again: `gate-together`, `gate-landed-before`, `gate-together-made`, `gate-main-moved` and others. These work in small repositories with a table of their own. From the real file they take only the functions. 18 to 41 commits a day changed it from 12-27 to 12-31.

## Plan

1. The functions and words that need no list stand in `scripts/lib/gate-words.mjs`. Those that work on a table get it as an argument. `gate-rules.mjs` exports them as before, with the real tables as defaults.
2. Who needs only those imports the new file: the fake table of `tests/support/gate-world.ts`, `gate-paths`, `gate-rebase`, `made-record`.
3. The rows about the real table that stood in files with such repositories move to `tests/gate-table.test.ts`.

The record of what a test read decides as before, with no exception.

## Acceptance

- [ ] Each test file that ran because of `gate-rules.mjs` in the two rounds: free of it or not, by its own record
- [ ] No row is lost, and the rows about the real table run at each change of it
- [ ] Trial: one more name in a list, and the files that would run before and after, with their seconds
- [ ] The other files that change daily and that many tests read: changes a day times cost

## Handoff log
