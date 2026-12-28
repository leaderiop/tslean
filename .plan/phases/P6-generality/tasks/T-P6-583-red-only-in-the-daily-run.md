---
id: T-P6-583
title: "A file that is red only when its tests share no work is no wrong record: the check is red and names it, and the reuse stays on"
phase: P6
lane: process
status: claimed
owner: obj-O3-rev-409
claimed_at: 2026-12-29T00:10Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "tests/test-reuse-commands.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-583 — Red only in the daily run

> **Filed 2026-12-29 under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order. Reviewer: obj-O3-375.

## Why
The daily check of 9c71f40be said `A RECORD WAS WRONG` for `packages/front/test/sweep-program-reuse.test.ts` and turned the reuse off for the machine. The record was right. The file answers differently with `TSL_TEST_FRESH=1` (T-P6-577), which the daily run alone sets, and the repetition set it too. Without the reuse each check and gate runs every test.

## Instructions
1. In the daily comparison, a file that is red, and red again alone with the variables of the daily run, runs once more alone without `TSL_TEST_FRESH`. `TSL_LEAN_PROBE_CACHE=off` stays: a kept answer of Lean must not make it green.
2. Green then, on the same tree, not at a later try, with the counts of its record: the record is right. The reuse stays on.
3. **The check stays red all the same and names the file.** Such a file is a real finding: either it is about the reuse itself, or it is green only because one of its tests uses the work of another. That is what the daily run is there to find.
4. In every other case nothing changes: `A RECORD WAS WRONG`, and the reuse is off.

## Acceptance criteria
- [ ] A row: red with the variable and green without it: the check is red, names the file and the reason, and the reuse is not off; the next check of main compares again
- [ ] Rows: red without it too, other counts without it, green only at a later try, an edit during the check: the reuse is off as before
- [ ] The repetition has the kept answers of Lean switched off
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The test itself: T-P6-577. A gate check with the variable: T-P6-579

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
