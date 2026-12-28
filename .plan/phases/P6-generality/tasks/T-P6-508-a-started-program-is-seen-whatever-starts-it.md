---
id: T-P6-508
title: "main is red: a check that looks for started programs does not see the helper of the tests"
phase: P6
lane: process
status: done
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
- [x] The row of `tests/run-check.test.ts` is green, also with T-P6-507, and recognises such a file however it starts the command
- [x] The seam check refuses `lake` and `lean` for each function of the list
- [x] A function that is missing from the list makes a row red
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T12:37Z · obj-O7-rev-421 · claimed → review (branch tsl/T-P6-508-starters, code 9fcc69f4e, equal to the approved 5029763c8)
- Did: `scripts/lib/command-starters.mjs` lists the functions of `node:child_process` and of `tests/support/run-command.mjs` that start a program. The guard of T-P6-483, the seam check and the row of `tests/run-check.test.ts` use it.
- For Stryker that row has no condition on the starter any more: no test file has the text of its command and does not start it. For `scripts/drt-mutation.mjs` it has one, since other tests import that script for its functions.
- The seam check did not see `lake` started through `runCommand` or `outputOf`. It does now, and finds none in the repository.
- A row compares the list with what the two modules have. Three mutants by hand, all killed: without `outputOf`, without `fork`, and with the helper's module not recognised.
- The 24 test files that read other test files, on 5029763c8 at weight 5: 1,535 passed. Which they are comes from what the recorded runs looked at, and from reading.
- T-P6-428 changes an import line of `scripts/check-lean-seam.mjs` beside mine; a6787355dd8cca3ec settles that in the next gate.
- Not run: `pnpm check` (the gate and the sentinel, PROTOCOL §9.2).
- Regenerated artifacts: none
- Open: the gate does not start a test that reads others by a glob when one of those changes: T-P6-494.

### 2026-12-28T12:38Z · obj-O3-rev-409 · review → done
- Verdict: APPROVED, code 9fcc69f4e. The four code files are equal to 5029763c8, which I read and ran.
- Run by me: the seam check on the repository is ok; `tests/run-check.test.ts` and `tests/blocking-calls-guard.test.ts` 66 passed, and 66 passed on a trial merge with tsl/T-P6-507-fifteen-files. With `fork` and `outputOf` out of the list, the row that compares it with the two modules is red.
- Not repeated by me: the 24 test files that read other test files (1,535 rows, the author's run).
- `pnpm check` has not run on this branch; it is deferred to the sentinel (PROTOCOL §9.2).
- The gate was still running when I wrote this. It lands only when it is green.
