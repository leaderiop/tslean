---
id: T-P6-634
title: "Each check writes down what its test files took, so the shadow mode can say whether skipping would pay"
phase: P6
lane: process
status: claimed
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
- [ ] Each check with records writes one line: the state of the front end, and for each test file its time alone, 0 when it was reused, null when it went to vitest
- [ ] `node scripts/test-record.mjs extractions` says by the numbers in the log of T-P6-580 whether it ended, is collecting, or is decided; no share before there is enough
- [ ] Nothing is skipped, a fault of the recording ends no check, and the key of the test records is as before
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
