---
id: T-P6-506
title: "The word that each command of a test gets is in no key of a recorded result"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-28T12:12Z
size: S
priority: normal
depends_on: [T-P6-486]
human_gate: null
touches:
  - "scripts/lib/record-key.mjs"
  - "scripts/lib/step-record.mjs"
  - "tests/run-command.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-506 — A word of a test is in no key

> **Filed 2026-12-28T12:12Z under PROTOCOL §16** by obj-O7-rev-421, a slice of T-P6-495 as a task of its own, because the gate lands only a task that is `done`. Reviewer: a1633c41cdf09db76.

## Goal
Two runs that differ only in `TSL_TEST_COMMAND` have the same key, for a check step, a test file and a suite.

## Why
`runCommand` gives each command `TSL_TEST_COMMAND` with a new value. `scripts/lib/step-record.mjs` put every `TSL_` variable into its key (but for `SCHEDULING`), and `scripts/lib/record-key.mjs` nearly every variable (but for `SESSION_ENV`). So a program that a test starts through the helper never meets its own record.

## Instructions
1. Both scripts leave the variable out of the key. The run still gets it: by it the helper finds what a killed command had started, so it is no part of `SESSION_ENV`.
2. The change ends every record once, as T-P6-493 does. Both land in one gate or directly one after the other (the coordinator's order).

## Acceptance criteria
- [x] Two runs that differ only in `TSL_TEST_COMMAND` have the same key in both scripts, and a test that is run under a record still ends what a killed command had started
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T12:13Z · obj-O7-rev-421 · claimed → review (branch tsl/T-P6-506-keys, code 1d2ab2c77; the reviewer approved it as d54b4d569, when it was a slice of T-P6-495)
- Did: `SCHEDULING` in `scripts/lib/step-record.mjs` and `environment()` in `scripts/lib/record-key.mjs` leave `TSL_TEST_COMMAND` out of the keys. It is no part of `SESSION_ENV`: `runEnvironment` of `test-record.mjs` takes those away from the run, and the helper would no longer find what a killed command had started.
- Rows, in `tests/run-command.test.ts` and not in the files that T-P6-493 changes: two real environments of `runCommand` differ in this one variable, both keys are the same, another `TSL_` variable changes them, and `runEnvironment` keeps this one.
- Three mutants by hand, each killed by one row: without the change in either script, and with the variable in `SESSION_ENV`.
- Checks at weight 5 with 2 workers: `run-command` 20 passed; the ten files of the records, the reuse, the declared inputs and the guard: Test Files  10 passed (10);Tests  530 passed (530)
- Not run: `pnpm check` (the gate and the sentinel, PROTOCOL §9.2).
- This ends every record once. It lands in the gate of T-P6-493 or directly beside it (the coordinator's order).
- Regenerated artifacts: none
- Since the review of d54b4d569 only the task's id in the title of the new rows is another one. Open: none here; the comment above `runEnvironment` is with T-P6-495.

### 2026-12-28T12:13Z · obj-O3-rev-409 · review → done
- Verdict: APPROVED, code 1d2ab2c77. Both scripts are byte-equal to d54b4d569, which I read; in the test file only the task's id in a title differs.
- Run by me on that code: `tests/run-command.test.ts` 20 passed. Two mutants in `record-key.mjs` (the variable back in the key; the variable in `SESSION_ENV`) are each red in one row. Not repeated by me: the mutant of `step-record.mjs` and the 530 tests of the ten files.
- That a run still ends what a killed command had started: the row holds that `runEnvironment` keeps the variable; the ending itself is held by the older rows of the same file.
- The exception, accepted: a test that reads this variable would not say so in its key. Its value is a new random word for each command, and today only the helper names it.
- `pnpm check` has not run on this branch; it is deferred to the sentinel (PROTOCOL §9.2).
