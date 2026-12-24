---
id: T-P6-119
title: "The longest test files no longer decide how long a full check takes"
phase: P6
lane: process
status: in-progress
owner: wf138-impl-T-P6-119
claimed_at: 2026-12-24T03:09:47+01:00
size: M
priority: critical-path
depends_on: [T-P6-114, T-P6-115]
human_gate: null
touches:
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/verify-interrupt.test.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/report-wide.test.ts"
  - "packages/cli/test/support/report-run.ts"
  - "packages/cli/test/support/wide-child.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/oracle-native.test.ts"
  - "packages/translate/test/support/oracle-process.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/lower-panic-queries.test.ts"
  - "packages/front/test/lower-panic-classes.test.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "tests/longest-first-order.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-119 — The longest test files no longer decide how long a full check takes

> **Filed 2026-12-23 by the orchestrator** (second batch) after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
No single test file takes more than a small share of the vitest wall time, with every assertion kept.

## Why
Measured from the agent logs of waves wf132 to wf136 (87 agents, 57.0 agent-hours; each call is counted once, by its main command): full checks 14.2 h, targeted tests 9.4 h, whole package suites 8.9 h, waits for load 6.4 h, other waits 6.8 h, thinking and writing 4.4 h.

The tests of one file run one after the other, so the longest file is a lower bound of the phase. In the overloaded check of wf136-train-4: verify.test.ts 1,177 s, report.test.ts 1,043 s, oracle.test.ts 689 s, pipeline.test.ts 278 s, name-capture.test.ts 268 s.

Added 2026-12-23 by the orchestrator: `packages/front/test/lower-panic.test.ts` takes about 800 s in every run of the vitest phase, with 4 to 16 workers (measured by T-P6-115). It bounds what more workers can gain, so measure it first. T-P6-120 also lists this file: whoever claims second must not claim while the other is active. The file is planned to be replaced later by programme 2's PAN epic (T-PAN-02, a run-time fault sweep, `.tasks/reports/AR2-filing-plan.md`); until then this task only measures it, shares its per-fixture extraction among the tests that only read it, and shards it, with no assertion removed.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-TRK-02.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- T-TRK-02 (why the files are ordered as they are), `keptElaborations` in `verify.test.ts`

## Instructions
1. Measure each file alone on a quiet machine first; the numbers above come from an overloaded one. Drop files that are fast there.
2. Find why each is slow: repeated whole-corpus runs, repeated `lake build`, fixed waits. Remove the repetition first (share one run among the tests that only read it), then split what remains.

## Acceptance criteria
- [ ] The full names of the tests before and after are listed and equal, or each change is explained
- [ ] `npx vitest run` of each changed file → exit 0; wall times before and after, with the loads, in the handoff
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- Tests that share one `.lake` must not build at the same time.

## Out of scope
- Deleting coverage.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
