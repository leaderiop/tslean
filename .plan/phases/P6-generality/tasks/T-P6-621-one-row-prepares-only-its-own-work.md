---
id: T-P6-621
title: "Who asks for one row of a test file waits for the preparation of that row only"
phase: P6
lane: process
status: claimed
owner: obj-O1-rev-262
claimed_at: 2026-12-29T11:28Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/function-through-a-key.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-621 — Who asks for one row of a test file waits for the preparation of that row only

> **Filed 2026-12-29T11:23Z under PROTOCOL §16** (O3) by obj-O3-375, from the measurement of T-P6-378 (`.plan/reports/P6-speed-measure.md`): the largest remaining cause of a missed row of D-33's target.

## Goal
The first answer of a task's own test comes in under 10 s for the middle run (D-33, "Target: ten times").

## Why
27 to 29 December, from the agents' transcripts: 360 runs of one test file, the middle one 12.2 s, 47 % under 10 s. To ask for one row (`-t`) does not help: 125 such runs, the middle one 12.1 s. The start is not the reason: a file with nothing to do takes 1.3 s with `npx vitest run`. 97 % of vitest's own time is in the tests. One file was tried: `packages/front/test/function-through-a-key.test.ts` has 557 rows, the middle one 0.11 s; that one row alone took 9.4 s, about 6.7 s of it in the tests' part, where the program for all rows is made. `tests/test-reuse-modules.test.ts` does it well: 50 s for the file, 3.7 s for one row.

## Instructions
1. Which files are asked for often and answer in over 10 s: 80 of 154 files in those two days. For the twenty with the most time: the seconds of the whole file, of the middle row, and of that row asked for alone.
2. Where one row costs much more than its own work: prepare on demand, in one helper and not in each file. A program that all rows share is still made once in a whole run.
3. Where the row itself is long, it is out of scope: T-P6-614 has the longest files.
4. `touches` holds the one file that was tried; list the others at the claim.

## Acceptance criteria
- [ ] The table of instruction 1, before and after, measured in the same way
- [ ] No row is gone and none compares less; the whole file takes no more processor time than before
- [ ] The middle of the agents' runs with `-t`, over two days after the change
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T11:28Z · obj-O1-rev-262 · todo → claimed
- Branch `tsl/T-P6-621`, worktree /home/yopu/Project/Perso/tsl-rev-576. Reviewer: ab8aa09ce4c03d8c2. First the measurement of instruction 1; the files to change are added to `touches` when it is there.
- Not here: the audit that Lean compiles on each run (T-P6-614), the reuse of extractions (T-P6-520).
