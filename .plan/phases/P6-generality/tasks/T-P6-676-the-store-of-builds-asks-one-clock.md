---
id: T-P6-676
title: "The store of builds tells the age of a folder by the clock of the files, so a run never removes its own"
phase: P6
lane: process
status: review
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

### 2026-12-30T00:57Z · obj-O7 · claimed → review
- **Did:** branch `tsl/T-P6-636-clock` on 4b7b33ac6 (the join of the 14). `makeRoom` gets the time of the folder that this run has just made and measures the age of the others against that. No other place of the product compares the clock with a file time in a way that matters: `sweepStaleSpecDirs` in the front end does so only for empty folders under a name that is no longer made.
- **Cause, reproduced:** a script that puts one build into a new store keeps it under the right date, and gives the ENOENT of place 1 with `scripts/lib/test-record-clock.mjs`.
- **Can a half-written build count as complete?** No. With a file taken out of the folder while the run still copied, the entry was stored with 5 files of 6. The next `take` refused it, removed it and left nothing in its target.
- **Rows:** a run 1000 days ahead, red with the old code; one 1000 days behind, which the old code passes too and which only guards. The row of a stopped run sets its time by the files.
- **Commands** on 3135e2711: `build-store.test.ts` 28 of 28 and `walled-build.test.ts` 22 of 22, each under the right date and with the clock of the recorder (run before the commit, on the same code but for a number in a comment). Type check of the packages ok.
- **Not run:** whole suites (in the gate), `pnpm check` (the sentinel's).
- **Seen and not changed:** `take` marks an entry as used by the clock of the process, so with a wrong clock the order in which old entries go can be another. No build is wrong by that.
- **Next:** review. Lands after the 14.
