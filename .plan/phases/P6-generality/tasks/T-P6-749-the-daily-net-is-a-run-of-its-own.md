---
id: T-P6-749
title: "The daily run without reuse is a run of its own, goes on where it was ended, and counts only what it compared"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T23:41Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/run-check.mjs"
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/heavy-queue.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-749 — The daily net is a run of its own, and it really compares

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. After T-P6-747 and T-P6-743, before T-P6-744.

## Goal
Once a day every test file runs without reuse and is compared with its record, as today. That run no longer stands between a landing and its push, and a day counts as covered only when the files were really compared.

## Why
From the logs of main's checks since 27 December:
- The complete run took 47 to 84 minutes (five runs, median 66). A green check that reused at least 900 files took 7 to 39 (30 runs, median 17), one that reused fewer than 130 took 26 to 76 (15 runs, median 58).
- **Three of the five complete runs compared 0 records** (b011d9d92, 6c712532b, 3a7fdc479). No record held for their tree. The one that was green (6c712532b) counted as the net of its day all the same. That is a hole, not only a delay.
- The other two found wrong records: 2 of 952 (c7b8a4ebf) and 1 of 1,039 (9c71f40be). So the net stays.

## Scope, with the coordinator's decision of 2026-12-31
1. **As loud as today.** A wrong record writes `OFF` and is dropped, and any red of the complete run stops the sentinel like a red main. The sentinel is a script of the coordinator outside the repository: this task gives the lines, the coordinator puts them in.
2. **It cannot be forgotten.** When the net has not been full for 36 hours, the check after a landing is the complete one, as today.
3. **It counts only what it compared.** The log says how many files were compared and how many were not.
4. **The check of main goes first.** Before 30 hours the complete run gives way to it. After 30 hours it is not ended any more.
5. **Load.** It runs on the newest green main in a worktree of its own, at low weight, and starts only when no gate runs. After 30 hours it has the normal weight of a full check.
6. **A run that gives way loses nothing.** Each file that was compared and held is noted with the time. The next start goes on with the files whose comparison is oldest or missing. The net is full when every file that can have a key was compared within the last 30 hours. A new record of a real run counts as compared at that run.

## To find out before the code
- **What a new record proves.** An ordinary run alone may use kept answers of Lean, and its tests may share work (`TSL_TEST_FRESH` is not set). The wrong record of 9c71f40be was of a file that was red only in the complete run. So a new record cannot stand for that part of the comparison without more. To answer with the code: which records come from a run that took nothing kept, and whether only those may count.
- **How large 6 becomes.** The files would run in parts, each with its own comparison. When that makes the code much larger, the coordinator hears it before it is built.
- **The check-steps.** The complete run makes them all again too. Where they stand in the net, and what notes their time.

## The cost, to be stated here before the review
Processor time a day, beside today's. Today the complete run takes the place of one ordinary check, so the new cost is at most one ordinary check a day, and less with 6. Processor time was in no log so far. It is measured on the complete run of 3a0486f44 (2026-12-31, 00:12), and on an ordinary check after it.

## What may be lost
A wrong record can let something through to GitHub for up to 30 hours and the length of a run, where it is about 23 hours now. The commit on which the complete run finds something is pushed already.

## Acceptance
- [ ] The answers above are in the log, each from the code
- [ ] Rows: a check of main reuses while the net is full; after 36 hours it is the complete one; a run without records to compare fills no net; a run that was ended goes on with the files that are left; a wrong record in a part turns the reuse off and is red
- [ ] The lines for the sentinel are handed to the coordinator
- [ ] PROTOCOL §9.2 says where the complete run is
- [ ] Clock and processor time of one real day, before and after
- [ ] `pnpm check` exits 0

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
