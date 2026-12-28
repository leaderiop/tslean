---
id: T-P6-579
title: "The gate runs the tests of the reuse once more without it"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-577]
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-table.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-579 — The gate runs the tests of the reuse once more without it

> **Filed 2026-12-28T23:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A change that breaks a test only where nothing is reused (`TSL_TEST_FRESH=1`) is red in the gate and not first in the daily check.

## Why
Red in the check of 9c71f40be (T-P6-577): only the daily check sets the variable, so no gate could see it.

## Instructions
1. A check of the table that runs, with `TSL_TEST_FRESH=1`, the test files that set the variable themselves, when the change reaches one of them. The files come from a rule over their text, not from a list by hand: today `sweep-program-reuse`, `kept-checker-panic-runs` and `extract-cache` of `packages/front`.
2. The records of a run with the variable never stand for one without it, nor the other way round.

## Acceptance criteria
- [ ] The change of T-P6-577 taken back is red in this check
- [ ] A new file that sets the variable is run without an edit of the table
- [ ] Its cost, in processor seconds
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
