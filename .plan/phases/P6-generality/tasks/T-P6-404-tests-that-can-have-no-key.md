---
id: T-P6-404
title: "36 test files can have no key and always run: give each its own processes, folders, clock and repository, so that its result can be reused"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-27T12:55Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean/helper-watch.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/drt/src/helper-watch.ts"
  - "packages/drt/test/helper-ends.test.ts"
  - "packages/drt/test/support/children.ts"
  - "packages/drt/test/support/stretch.ts"
  - "packages/drt/test/tsrunner.property.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/front/test/mutation-specs-effects-specs.test.ts"
  - "packages/front/test/specs-wiring.test.ts"
  - "scripts/check-steps/14-determinism.mjs"
  - "scripts/check-steps/71-census-freshness.mjs"
  - "scripts/lib/qadi-snapshot.mjs"
  - "scripts/record-tsir.mjs"
  - "tests/check-extract-callers.test.ts"
  - "tests/check-translate-imports.test.ts"
  - "tests/compare-outputs.test.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/qadi-snapshot.test.ts"
  - "tests/recorded-tsir-fresh.test.ts"
  - "tests/step-record.test.ts"
  - "tests/stryker-lean-skip.test.ts"
  - "tests/support/start-times.ts"
  - "tests/tsl-census-readonly.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-404 — The test files that can have no key

> **Filed 2026-12-27T12:55Z under PROTOCOL §16** by obj-O7, on the coordinator's order, from the measurements of T-P6-373 (`/home/yopu/.local/state/tslean-drafts/split-373/study.md`).

## Goal
A test file whose subject is not the machine depends on nothing but files, so T-P6-375 can reuse its result.

## Why
In the records of 9a0308ee4, 39 of 870 test files have no key: 1,734 s of 11,111 s, 15.6 % of the test time. The largest reason is "lists the processes of the machine".

## Read first
- `scripts/lib/test-record.mjs` of T-P6-375 (`readLog`): the reasons, and what the tracer sees. No file of that task is changed here.
- `packages/drt/src/helper-watch.ts` (T-P6-391): the watchdog that most of these files start.

## Instructions
1. For each file the reason, found in the log of the tracer and not guessed.
2. For each reason the smallest honest change. A test whose subject is the machine keeps no key: it is split off and small.
3. For each changed test the defect it exists for is planted and still caught, and a process of another worktree does not make it red.
4. The inputs of check-steps 71 and 14, from a trace of what each reads.

## Acceptance criteria
- [ ] The handoff lists every file with its seconds, its reason, and what became of it
- [ ] Files and seconds without a key, before and after, measured with the tracer of T-P6-375
- [ ] For each changed test a planted defect that it catches, with the command
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `tests/generality-proofs-step.test.ts` and the builds of Lean (T-P6-403); the files of T-P6-375, its tests included.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
