---
id: T-P6-508
title: "main is red: a check that looks for started programs does not see the helper of the tests"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-28T12:34Z
size: S
priority: critical-path
depends_on: [T-P6-486]
human_gate: null
touches:
  - "scripts/lib/command-starters.mjs"
  - "scripts/check-lean-seam.mjs"
  - "tests/run-check.test.ts"
  - "tests/blocking-calls-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-508 — A started program is seen, whatever starts it

> **Filed 2026-12-28T12:34Z under PROTOCOL §16** by obj-O7-rev-421, a repair of T-P6-486 (landed as 987b2fbe8), on the coordinator's order. It lands in a gate of its own.

## Goal
The checks that look for a started program in the text of a file share one list of the functions that start one, and a function that is missing from it makes a row red.

## Why
`tests/run-check.test.ts` recognises a test file that starts Stryker by its import of `node:child_process`. T-P6-486 gave `tests/mutation-incremental.test.ts` the function `runCommand`, so the row is red on main. The list of excluded files is right; nothing ran that should not. `scripts/check-lean-seam.mjs` looks for the names of Node's functions too, so it is green for a test that starts `lake` through `runCommand` or `outputOf`. The gate did not start the red file: it reads the test files by a glob, and names none (T-P6-494).

## Instructions
1. One list, `scripts/lib/command-starters.mjs`, for the guard of T-P6-483, the seam check and the row of `run-check.test.ts`.
2. A row compares the list with what `node:child_process` and `tests/support/run-command.mjs` have.

## Acceptance criteria
- [ ] The row of `tests/run-check.test.ts` is green, also with T-P6-507, and recognises such a file however it starts the command
- [ ] The seam check refuses `lake` and `lean` for each function of the list
- [ ] A function that is missing from the list makes a row red
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
