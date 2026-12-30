---
id: T-P6-676
title: "The store of builds tells the age of a folder by the clock of the files, so a run never removes its own"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-30T00:50Z
size: S
priority: normal
depends_on: [T-P6-636]
human_gate: null
touches:
  - "packages/cli/src/lean/build-store.ts"
  - "packages/cli/test/build-store.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: null
---

# T-P6-676 — One clock for the store of builds

> **Filed 2026-12-30 under PROTOCOL §16** (O7) by obj-O7 on the coordinator's order, after `build-store.test.ts` (16 rows) and `walled-build.test.ts` (9 rows) were red alone on place 1.

## Goal
A run keeps what it built, whatever date its process has.

## Why
`makeRoom` removes each `new-…` folder whose file time is more than a day behind `Date.now()`. Where the two clocks differ by more than that, it removes the folder that the run has just filled, and `list.json` finds no folder (ENOENT). The recorder of the tests runs each file with the calendar 1000 days ahead first, so both files are red there each time and get no record. A user meets it only with a clock that is set during a run, or a home folder on a server with a wrong clock. Then a build is not kept and is made again; no wrong build is taken, since `take` hashes what it copies.

## Instructions
1. The age is the difference to the folder that the run has just made: one clock.
2. A row with a process 1000 days ahead, and one behind.
3. The row for what a stopped run left sets its time by the clock of the files.

## Acceptance criteria
- [ ] Both test files are green under the right date and with `scripts/lib/test-record-clock.mjs`
- [ ] The new row is red with the old code
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
