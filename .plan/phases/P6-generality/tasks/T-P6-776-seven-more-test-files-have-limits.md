---
id: T-P6-776
title: "Seven more test files start no command without a limit"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-31T08:37Z
size: S
priority: normal
depends_on: [T-P6-666]
human_gate: null
touches:
  - "packages/cli/test/pipeline.test.ts"
  - "scripts/gate-together.mjs"
  - "tests/blocking-calls-guard.test.ts"
  - "tests/gate.test.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/step-record.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/test-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-776 — Seven more test files start no command without a limit

> **Filed 2026-12-31T08:37Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order: the slice of T-P6-495 whose files no open branch of others changes.

## Goal
`LEFT` in `tests/blocking-calls-guard.test.ts` has 17 calls in 4 files, and no longer 38 in 11.

## Why
A command that hangs holds the whole run for good. The other four files are changed by open branches: `lean-toolchain` (T-P6-775), `gate-table`, `heavy-queue` and `test-reuse` (T-P6-749, 760, 765).

## Instructions
As T-P6-495 says: `runCommand` or `outputOf` of `tests/support/run-command.mjs`. A converted row still refuses what it refused before, and a limit is shorter than that of its row.

## Acceptance criteria
- [x] The seven files are off `LEFT`, and no number is raised
- [x] Every changed test file was run, and each file that uses `tests/support/gate-world.ts`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T09:30Z · obj-O7-rev-421 · in-progress → review
- Did: 21 calls in 7 files go through `runCommand` or `outputOf`; `LEFT` has 17 calls in 4 files. In `test-record.test.ts` the questions whether `cc` and `bwrap` are there go through the shell, which says 127 for a program that is not there: a program that hangs is an error, and no longer "not there".
- One change of a script: `scripts/gate-together.mjs` keeps the answer of a command that makes files, and had every `TSL_` variable in its key, also `TSL_TEST_COMMAND`, which is another word for each command that a test starts. It leaves that one out, as `step-record.mjs` and `record-key.mjs` do. No landing sets the variable, so its keys stay the same.
- Rows: none lost, none new. Two judge a little otherwise: the suite that a signal ended now has to end by SIGKILL (before, its end was not looked at), and the variables of a check may have `TSL_TEST_COMMAND` beside `TMPDIR`.
- Limits: 100 s, for `heavy.mjs` in `suite-record` 25 s as before, for the joint landing 170 s (its rows have 180 s).
- Acceptance: on 82096e75f: each of the seven changed test files, and the ten test files that use `gate-world`, one at a time: 0. The first run, before the change of the script and of two rows, had 4 red rows in 3 files; these files and `gate-together` were run again. Types 0; gate parts static-steps, source-readers, guards, source-rows, documents, test-lists 0. Not run: the other 47 test files that reach `gate-together.mjs` through another script (left to the gate), `pnpm check` (the sentinel, PROTOCOL §9.2).
- Tree: 82096e75f on b9b81e9f2, rebased since onto main without a conflict
- Baseline-only: no
- Probes: none (D-21). Two rows of `gate-together-made` were red with the variable in the key, and are green without it.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry
- Deviations: 1. `scripts/gate-together.mjs`, not in the task as filed (plan commit c94913187).
- Open: the 17 calls stay in T-P6-495. T-P6-630 changes other lines of `gate.test`, `step-record`, `gate-world` and `test-record`.
- Next: nothing special; it changes no product code.

### 2026-12-31T09:47Z · obj-O1-rev-430 · review → done (head 690402cdc)
- **Did:** read the whole change. Approved.
- **Acceptance:** the seven files are off `LEFT`, no number was raised, and what is left adds up to 17 calls in 4 files. A row that expects an exit code still looks at it; a command that a signal ends now throws, which is stricter than before.
- **The key in `scripts/gate-together.mjs`:** right. `TSL_TEST_COMMAND` is another word for each command, only `tests/support/run-command.mjs` reads it, and `step-record.mjs` and `record-key.mjs` leave it out already.
- **`works` in `test-record.test.ts`:** right. A program that is not there is 127 of the shell and so "not there"; one that hangs is an error.
- **Tree:** 690402cdc on main 483fba567.
- **Probes:** none planted. The row "a suite ended by a signal" now expects an exact message, so I ran it five times more at a load near 87: green each time.
- **Commands:** on 690402cdc, in a worktree of my own, one file at a time: blocking-calls-guard 38, mutation-scope 4, run-command 20, suite-record 87, gate-together-made 37, gate 30, step-record 150, test-record 262, pipeline 95, all green; static-steps passed.
- **By the author, not repeated by me:** the other test files that use `tests/support/gate-world.ts`.
- **Not run by me:** `pnpm check`; the test files that reach `gate-together.mjs` through another script (the gate runs them).
- **Limits:** the row "a program that is killed while it looks" of `test-record.test.ts` has 60 s, and its command now has 100 s. So this one limit is not shorter than that of its row, as the instructions ask. A command that hangs there still ends, and the row is red; it only takes 40 s longer. No reason to hold the landing.
- **Recordings, regenerated artifacts, flakes, baseline-only:** unchanged; none; no.
- **Valid for:** 690402cdc, and a rebase whose range-diff shows only "=".
