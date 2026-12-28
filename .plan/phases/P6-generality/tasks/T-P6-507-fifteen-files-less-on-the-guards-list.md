---
id: T-P6-507
title: "The 35 calls without a limit in the 15 listed test files that no open branch changes"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-28T12:12Z
size: S
priority: normal
depends_on: [T-P6-486]
human_gate: null
touches:
  - "features/step-definitions/DrtSteps.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/front/test/computed-key-of-a-class.test.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "tests/mutation-guard-census.test.ts"
  - "tests/pipe-11-lean-run.test.ts"
  - "tests/pipe-12-lean-scripts.test.ts"
  - "tests/record-tsir.test.ts"
  - "tests/recorded-tsir-faults.test.ts"
  - "tests/run-check.test.ts"
  - "tests/support/reuse-repository.ts"
  - "tests/test-reuse-during.test.ts"
  - "tests/with-main-lock.test.ts"
  - "tests/worker-result.test.ts"
  - "tests/blocking-calls-guard.test.ts"
  - "scripts/with-main-lock.mjs"
  - "tests/support/run-command.d.mts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-507 — Fifteen files less on the list of the guard

> **Filed 2026-12-28T12:12Z under PROTOCOL §16** by obj-O7-rev-421, a slice of T-P6-495 as a task of its own, because the gate lands only a task that is `done`. Reviewer: a1633c41cdf09db76.

## Goal
The fifteen files are off the list `LEFT` in `tests/blocking-calls-guard.test.ts`.

## Why
A command without a limit can hold the run for good (T-P6-483). These files are still on the list of the guard, and no open branch changes them.

## Instructions
Points 2 and 4 to 7 of the instructions of T-P6-495. A row that needs the raw result of a command (`tests/worker-result.test.ts` judges a killed child) keeps `spawnSync`, with a limit and SIGKILL written at the call.

`scripts/with-main-lock.mjs`, found by a red row of one of the fifteen files: it listens for signals after it has started its command. A signal in between ends the script alone, and the command goes on without the lock. It has to listen first.

## Acceptance criteria
- [ ] A signal right after the start of the command ends the command too, and releases the lock over `main`
- [ ] The fifteen files are no longer in `LEFT`, and no number of the others is raised
- [ ] A command that has to succeed throws for any other exit code, and when it is killed
- [ ] In these files no command that was killed at its limit passes for an answer inside a `catch`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
