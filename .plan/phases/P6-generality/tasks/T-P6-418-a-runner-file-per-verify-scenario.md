---
id: T-P6-418
title: "The scenarios of ts-lean verify run one after another in one file, 530 s alone at the end of a check: a runner file for each, and the gherkin files beside the others"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-27T19:50Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "features/README.md"
  - "features/step-definitions/PartOfFeature.ts"
  - "features/ts_lean_verify*.steps.test.ts"
  - "features/ts_lean_analyze*.steps.test.ts"
  - "features/ts_lean_drt*.steps.test.ts"
  - "scripts/lib/test-reuse.mjs"
  - "spec/README.md"
  - "spec/traceability.md"
  - "tests/feature-runners.test.ts"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-458
---

# T-P6-418 — A runner file per scenario of verify

> **Filed 2026-12-27T19:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
No test file above 60 s, and none that runs alone at the end while the processor is idle.

## Why
In the check of 6dc6873ef `features/ts_lean_verify.steps.test.ts` took 530 s and `ts_lean_analyze.steps.test.ts` 69 s, one after the other, of 1,056 s for all tests. Eight scenarios each run the whole `verify`.

## Read first
- `features/step-definitions/VerifySteps.ts`, `SERIAL_PROJECT` in `scripts/lib/test-reuse.mjs`.

## Instructions
1. Runner files that choose their scenarios by tag. No scenario and no step changes.
2. A guard: each scenario of a feature that has a runner runs in exactly one file, also a new one.
3. Gherkin files run beside the others where each file has a process of its own.

## Acceptance criteria
- [ ] The guard is red for a scenario that is missing, one that is there twice, and a new one
- [ ] The files side by side, several at once, at a load above 40: green
- [ ] Seconds per file before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
