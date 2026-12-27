---
id: T-P6-409
title: "The check script-tests of the gate cost 750 processor seconds for 7 changed lines: cut what its test files repeat, and take from a record what did not change"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-27T16:43Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/step-record.mjs"
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/run-check.mjs"
  - "scripts/test-record.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/gate.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/load-flakes.test.ts"
  - "tests/pipe-12-lean-scripts.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "tests/run-check.test.ts"
  - "tests/step-record.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/support/compile-cache.ts"
  - "tests/support/reuse-repository.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-changes.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/test-reuse-during.test.ts"
  - "tests/test-reuse.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-409 — The cost of the script tests

> **Filed 2026-12-27T16:43Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A change of the scripts pays only for the tests that could answer differently, and each of these does no work twice.

## Why
For the merge 29f15ff60, 7 lines in `scripts/lib/test-reuse.mjs` and one test, `script-tests` ran 18 test files in 398 s. The target for a whole merged change is 1,000 processor seconds.

## Read first
- `scripts/lib/gate-rules.mjs` (`testsNaming`, the row `script-tests`), `scripts/lib/test-reuse.mjs`, `scripts/lib/test-record.mjs` (`readLog`).

## Instructions
1. The processor seconds of each of the 18 files, and why it was picked.
2. Cut what they repeat, without dropping or weakening a test: starting node, compiling the CLI's TypeScript, git, scratch repositories, hashing a program.
3. A file that is picked only by a name does not run when its record shows that nothing it reads changed. No red since 2026-12-24 would have been missed.
4. In a commit of its own, because it ends every record once: a run that removes a file it did not write, outside the repository too, gets no record; nor does one that uses shared memory, semaphores or queues of the system.

## Acceptance criteria
- [ ] Before and after per file, in processor seconds, measured the same way, two runs each
- [ ] The reds of `main` since 2026-12-24, each with what the new rule does
- [ ] Mutants made by hand show that no changed test is weaker
- [ ] The commit of item 4 is announced to the coordinator before its merge
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The files of T-P6-404 until it is on `main`: `tests/step-record.test.ts`, `tests/heavy-queue.test.ts`, `vitest.config.ts`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T17:29Z · obj-O3-375 · plan amendment (PROTOCOL §6.3)
- On the coordinator's order after a front suite of 45 min: the log of `scripts/lib/test-reuse.mjs` names what still runs and what is red, and a red file runs again only where that can change the answer. `tests/heavy-queue.test.ts` and `tests/step-record.test.ts` are changed on T-P6-404 only, after its merge.

### 2026-12-27T18:30Z · obj-O3-375 · plan amendment (PROTOCOL §6.3)
- By the orders of the coordinator of today: `tests/test-reuse.test.ts` becomes three files (`-changes`, `-during`), and the test files of the tools that can have no key from the tracer declare what they need (`scripts/lib/declared-inputs.mjs`, its test, and `scripts/test-record.mjs prove`, which checks them).
