---
id: T-P6-869
title: "A test stops a command by its processor time or by its standing still, not by the clock of a busy machine"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2027-01-02T02:39Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "tests/support/run-command.mjs"
  - "tests/support/command-watch.mjs"
  - "tests/run-command.test.ts"
  - "tests/recorded-tsir-faults.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "tests/pipe-11-lean-run.test.ts"
  - "packages/cli/test/support/lean-replay.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/analyze-lean-replay-build.test.ts"
  - "scripts/lib/gate-rules.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-869 — A limit on a command of a test is not a limit on the machine

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-O7-rev-421, by order of the coordinator. Reviewer: a92d7a85af4dcdf1b.

## Goal
A command that a test starts is stopped when it has used too much processor time, or when it stands still. A busy machine alone stops none.

## Why
`tests/recorded-tsir-faults.test.ts` was red twice on 2027-01-02 (02:45, 03:32) by the 100 s limit of `runCommand`, at a load of 99 to 244. The command needs about 11 s of processor time. Each such red costs a repeat.

**How often, from the kept outputs of red test files** (`~/.cache/tslean/test-record/red-outputs`, 201 files, the oldest of 2026-12-31T02:31Z; a red that vitest itself repeated is not among them). Rows that start a whole command:

| File | Red by a limit | Which limit |
|---|---|---|
| recorded-tsir-faults | 4 | the command's 100 s twice, the row's 120 s twice |
| run-check-known-failures | 4 | the row's 90 s, one row with several commands |
| check-step-10-adapter | 4 | the hook's 120 s; all before T-P6-784 repaired it on 2026-12-31 |
| analyze-lean-replay-build | 1 (3 rows) | the command's 100 s |
| analyze-lean-replay | 1 | the row's 120 s |
| pipe-11-lean-run | 1 | the row's 120 s |

So the limit of the row has to give way too: each command in it has a limit of its own.

## Instructions
1. `runCommand` gets a limit by processor time (`processorMs`), of the command and its descendants, with standing still on the clock as the second condition. One helper, and the one reader of processor time that exists (`processTime` in `packages/drt/src/given-time.ts`).
2. The rows above move to it, but for check-step-10-adapter, which was not red since its repair.
3. Rows: a command that spins is stopped by processor time; one that sleeps for ever by standing still; one that is slow because others run is not stopped.

## Acceptance criteria
- [ ] The three rows of step 3
- [ ] What the command had started is ended in both cases
- [ ] The files of the table are moved and green
- [ ] Hand-applied mutants of the rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Rows that do their work in the process of the test and were red by the timer of vitest: kept-library (11 outputs), another-program, changed-built-in-table, unlinked-names, syntax-against-node, the row `--jobs` of the cli's drt test. No command is stopped there.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
