---
id: T-P6-124
title: "A full check re-runs alone, by itself, the test files that failed only because the machine was overloaded"
phase: P6
lane: process
status: in-progress
owner: wf139-impl-T-P6-124
claimed_at: 2026-12-24T09:46Z
size: M
priority: critical-path
depends_on: [T-P6-118, T-P6-119]
human_gate: null
touches:
  - "scripts/run-check.mjs"
  - "scripts/lib/load-flakes.mjs"
  - "scripts/check-steps/README.md"
  - "tests/load-flakes.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-124 — A full check re-runs alone, by itself, the test files that failed only because the machine was overloaded

> **Filed 2026-12-24 by the orchestrator**, after the owner's message of 2026-12-23 (priority to the development experience) and the open point of T-P6-115's third review.

## Goal
An agent no longer re-runs files by hand to show that a red full check is a load flake (§7 *Load flakes*, §11 rule 10): the check does it, records the evidence, and says clearly which case it is.

## Why
Six of the seven full checks reported between 2026-12-24 01:43 and 10:30 by wave wf138 (reviews of T-P6-115, 118, 119, train of T-P6-114, and the implementers' runs) ended red on timing failures that passed alone (one more, the implementer run of T-P6-116, was red on its own defect); only the review run of T-P6-116 exited 0. Files seen: `packages/drt/test/run.test.ts`, `packages/drt/test/tsrunner.test.ts`, `packages/cli/test/oracle-build.test.ts`, `packages/cli/test/scale-bound.test.ts`, `packages/front/test/{expression-chain-depth,instance-id-schema,origin,overload-implementations,scale-sweep}.test.ts`, `tests/{mutation-runner-calibration,nightly-workflow,stryker-coverage-copy}.test.ts`. The heavy-run queue (T-P6-115) holds back our own runs only; another user's jobs raised the load to 127 during one check and to 283 before another.

## Decision
- D-01 stands: the full check stays the gate. This automates the existing rule; it does not widen it.
- No time limit is raised here.

## Read first
- PROTOCOL §7 *Load flakes*, §9 step 5, §9.1 step 5, §11 rule 10; `scripts/run-check.mjs` (the known-failure baseline)

## Instructions
1. Sample the 1-minute load during the vitest phase, with times, and keep for each failing file the highest load while it ran.
2. After the phase, if there are failures outside the baseline, re-run each failing file alone, whole, once. Bound the number of files (propose a number from the records above); above it the check is red without re-runs.
3. A file counts as a load flake only if it passed alone **and** the load while it failed was above the guard (24). A failure at a lower load stays red even if the re-run passes. So does a file that fails again, a run that collected fewer tests than the first, and a crash of vitest itself.
4. Print one block that a handoff can quote: file, test, both loads, both results. Print a distinct last line for "passed with load flakes"; never the plain "all steps passed".
5. Never re-run on GitHub CI. `TSL_CHECK_PROFILE=local` re-runs like the default.
6. Amend §7, §9 and §11 rule 10 so that the block replaces the hand-made re-run, and say what exit code the case has.

## Acceptance criteria
- [ ] `npx vitest run tests/load-flakes.test.ts` → exit 0, with one test per rule of instruction 3 and one for CI
- [ ] Hand-applied mutants: each rule of instruction 3 removed, each killed
- [ ] `npx vitest run tests/check-plan.test.ts` → exit 0 before and after the PROTOCOL edit
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5)

## Pitfalls
- A real, rare bug can look like a flake. Keep a list of flakes per file across runs in the state directory, so a file that flakes often gets a task of its own.
- The re-runs belong to the same queue slot (§14): never queue inside a queued run.

## Out of scope
- `scale-sweep`'s bounds (T-P6-122).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
