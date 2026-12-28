---
id: T-P6-416
title: "The tests of our own tools start whole checks and can have no key, so they run in every check: each declares what it needs, and every run that gives a key proves the declaration"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-27T19:23Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - ".reports/tsl/ci/README.md"
  - "scripts/lib/check-profile.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/drt-mutation-post-state.test.ts"
  - "tests/drt-mutation-real-runs.test.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "tests/hand-mutants-answers.test.ts"
  - "tests/hand-mutants-file.test.ts"
  - "tests/hand-mutants.test.ts"
  - "tests/run-check.test.ts"
  - "tests/support/drt-mutation-roots.ts"
  - "tests/support/hand-mutants-repository.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-answers.test.ts"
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

# T-P6-416 — The tests of the tools declare their inputs

> **Filed 2026-12-27T19:23Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order. It carries on T-P6-409.

## Goal
A test file of our own tools runs only when something it needs has changed. No declaration is believed: the run that gives a key proves it.

## Why
These files start checks, queues and tracers, so the tracer finds a reason against a key each time. They took about 400 s of processor time in every check.

## Read first
- `scripts/lib/test-record.mjs` (`readLog`, `measure`), `scripts/lib/test-reuse.mjs`, T-P6-409.

## Instructions
1. A file that can be traced keeps the list of the tracer and waives named reasons only. A file that starts the tracer declares a list by hand.
2. A list written by hand gives a key only for a run in which everything outside it is spoiled, and, after a change of the list or of the test, for a second one in which it is not there.
3. A change of the declarations ends no record of another file.
4. In commits of their own, because they end every record once: the two reviewed commits of `tsl/T-P6-409-key-reviewed`.

## Acceptance criteria
- [ ] Rows that leave something out of a declaration: a file, a file that only has to be there, the names of a folder, git, what Lean built; each gives no key
- [ ] Mutants made by hand are killed
- [ ] Processor seconds of the declared files before and after, for a change none of them can see
- [ ] It lands shortly before the daily run of main, announced to the coordinator
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
