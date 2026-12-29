---
id: T-P6-634
title: "Each check writes down what its test files took, so the shadow mode can say whether skipping would pay"
phase: P6
lane: process
status: review
owner: obj-O2
claimed_at: 2026-12-29T15:39Z
size: S
priority: normal
depends_on: [T-P6-520]
human_gate: null
touches:
  - "scripts/lib/shadow-extractions.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/shadow-extractions.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-634 — Each check writes down what its test files took

> **Filed 2026-12-29T15:39Z under PROTOCOL §16** by obj-O2, from T-P6-580 on the coordinator's order: the part that has to be on main before the evidence can be collected.

## Goal
From the rows of the shadow mode it can be said what part of the test time of a change the skipping of T-P6-580 would save, by numbers that were written down before.

## Why
The rows of T-P6-520 name only the test files that qualify. A change of the front end after which none does leaves nothing, and the time of the other files is nowhere. A share from these rows would be too good.

## Acceptance criteria
- [x] Each check with records writes one line: the state of the front end, and for each test file its time alone, 0 when it was reused, null when it went to vitest
- [x] `node scripts/test-record.mjs extractions` says by the numbers in the log of T-P6-580 whether it ended, is collecting, or is decided; no share before there is enough
- [x] Nothing is skipped, a fault of the recording ends no check, and the key of the test records is as before
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T15:39Z · obj-O2 · claimed → review
- Did: `test-reuse.mjs` writes `extraction-checks.jsonl` after the files that run alone; `shadow-extractions.mjs` has the numbers of T-P6-580 (`DECISION`), `savingOf` and `decide`; `test-record.mjs extractions` prints the state. A row names its programs with their times.
- Acceptance: `npx vitest run tests/shadow-extractions.test.ts` 11 passed; `tests/test-reuse.test.ts` 75 passed, before the last small change of `decide`. `extractions` says "collecting: 0 of 50 changes, 0 of 24 hours, no miss".
- Probes: 15 planted mistakes, all red, before that last change (a change counts only when its check is on record), which has a row and no planted mistake.
- The key of a test record holds `noted-extractions.mjs` and none of the files changed here, so no kept result ends.
- One row of mine was red after the rebase, five times of five: it asked a second of a run that fails at once, which held only on a busy machine. The row is repaired, the code was right.
- Not run: the gate.
- Limits: elapsed seconds; a file in vitest has no time and counts with the mean of the others; one line for each check, one entry for each of its files, and nobody shortens the file.
