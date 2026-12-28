---
id: T-P6-452
title: "A test file that leaves a process alive holds its traced run for ever, and nothing names it: the run ends what is left, is red, and names the file and each process"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-28T00:17Z
size: M
priority: normal
depends_on: [T-P6-444]
human_gate: null
touches:
  - "scripts/lib/leftovers.mjs"
  - "scripts/lib/leftovers-global.mjs"
  - "scripts/lib/leftovers-setup.mjs"
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-record-run.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/live-reporter.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/load-flakes.mjs"
  - "scripts/lib/known-failures.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/heavy.mjs"
  - "scripts/run-check.mjs"
  - "scripts/check-steps/README.md"
  - "vitest.config.ts"
  - "tests/leftovers.test.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/run-check.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "packages/front/test/support/kept-checker.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-452 — A process that a test leaves behind is named

> **Filed 2026-12-28T00:17Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A test file that leaves a process alive is red within seconds, and the message names the file and the process.

## Why
In the night of 2026-12-28 `tests/worker-result.test.ts` (T-P6-446) held the gate of a landing for about 11 minutes, until a person ended the processes it had left. The tracer waits for every descendant, so its run never ends. The log only counted seconds. Outside the tracer nobody sees them: 56 such processes of two worktrees were alive.

## Read first
- `main` of `scripts/lib/test-record-trace.c`, `measure` of `scripts/lib/test-record.mjs`, `scripts/lib/memory-scope.mjs` (T-P6-444), T-P6-391.

## Instructions
1. Red row first: a test file that starts a process, does not end it and passes.
2. A traced run: when the runner of the tests has ended and descendants are alive after a short time of grace, the run ends them, is red, keeps no record, and names the test file and the command line and the age of each. Measure what good runs need, and take the grace from that.
3. A run of plain vitest notices them too. Say how, and what it cannot tell (which file of a run with several workers).
4. A single file has a limit on its time, far beyond its recorded time; the message has the name of the file. No limit is so near that a busy machine makes a good file red.
5. Only processes that the run started are ended.

## Acceptance criteria
- [ ] Rows for 1 to 5; hand mutants
- [ ] Hand mutants of `packages/front/test/support/kept-checker.ts` as T-P6-477 changed it (owed by that task, which lands without them; like those above they wait for the owner's answer, and nobody runs them before)
- [ ] The measured time that good runs need after the end of the runner
- [ ] Which test files of today leave a process, and what was done about each
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
