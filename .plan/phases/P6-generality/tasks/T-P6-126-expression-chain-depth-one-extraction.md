---
id: T-P6-126
title: "expression-chain-depth extracts its fixture once, not in every test, so its tests stop running into the 30 s timeout"
phase: P6
lane: process
status: in-progress
owner: wf141-impl-T-P6-126
claimed_at: 2026-12-24T12:03Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/expression-chain-depth.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-126 — expression-chain-depth extracts its fixture once, not in every test

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by wf139-impl-T-P6-124, from the implementer's full check of T-P6-124.

## Goal
No test of `packages/translate/test/expression-chain-depth.test.ts` comes near its 30 s timeout in a full check.

## Why
- Tests of this file timed out at 30 s in three full checks of 2026-12-24: T-P6-118 (two tests), T-P6-119 (two tests) and T-P6-124 (one test). In the last one the 1-minute load was at most 16.1 while the test failed, below the guard of 24, so by PROTOCOL §7 it is a finding and not a load flake.
- Alone at load 12, each test that calls `extracted()` takes 5.3 to 5.9 s, and the file 61 s. `extracted()` extracts and typechecks the same fixture project again each time.
- Since T-P6-124 such a failure keeps the full check red, whatever the file does alone.

## Instructions
1. Extract the fixture once for the file. A test must not see what another one changed: check that nothing mutates the module, or give each test its own copy.
2. The one shared extraction gets a timeout of its own that fits it. Do not raise the timeout of the tests.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/expression-chain-depth.test.ts` → exit 0, the same 20 tests, with the wall time before and after
- [ ] Hand-applied mutants: for two of the tests that read the extraction, the behaviour each guards is broken and the test fails
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Other slow test files; the timeouts of `vitest.config.ts`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
