---
id: T-P6-126
title: "expression-chain-depth extracts its fixture once, not in every test, so its tests stop running into the 30 s timeout"
phase: P6
lane: process
status: done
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
- [x] `npx vitest run packages/translate/test/expression-chain-depth.test.ts` → exit 0, the same 20 tests, with the wall time before and after
- [x] Hand-applied mutants: for two of the tests that read the extraction, the behaviour each guards is broken and the test fails
- [x] `node scripts/check-plan.mjs` exits 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Other slow test files; the timeouts of `vitest.config.ts`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T12:15Z · wf141-impl-T-P6-126 · in-progress → review
- Did: `packages/translate/test/expression-chain-depth.test.ts` only. `extracted()`, called by 11 tests, is replaced by one file-level `beforeAll` with its own timeout of 180 s. The module is deep-frozen, so a test that changes it throws. The tests that no longer await are synchronous; no assertion and no test timeout changed.
- Acceptance:
  - `npx vitest run packages/translate/test/expression-chain-depth.test.ts --reporter=verbose` → exit 0, 20 passed (20), the same 20 names. Before: exit 0, 20 passed, wall 78.5 s, each extracting test 5.7 to 7.7 s (load 10.9 at the start, 15.4 at the end). After: wall 14.8 s, slowest test 1.3 s, every test under the 30 s default at most 0.6 s (load 16.4 at the end).
  - hand-applied mutants → all fail, see Probes.
  - `node scripts/check-plan.mjs` → exit 0, 824 tasks valid.
  - `TSL_CHECK_PROFILE=ci pnpm check` → deferred to §9 step 5 (or the merge train §9.1).
  - `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → exit 0. `node scripts/check-plan.mjs --touches-diff T-P6-126` → exit 0, 2 changed paths, all inside.
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3502 passed (3502), 227 files; record e9e48af3634e3384.
- Tree: afbab7d6816b75d4a89c338ab3e742f0205d37a5 (before this entry); base 18a9c5afeb2c1de439b9cba16852b60a13092f2b
- Baseline-only: not judged, no full check run (§7)
- Probes: 4 run, 4 killed.
  - `stmt.ts`, the ladder's index `k` → `k + 1` → "a ladder is the tests as thunks…", "the cases are the rungs…", "the scrutinee is evaluated once…", "the checked module elaborates whole…"
  - `expr.ts`, an `and` chain emitted with `anyM` → "a fallible chain is one binding over thunks…", "the checked module elaborates whole…"
  - `stmt.ts`, the ladder ignores `flatChains.enabled` → "under the bound, and with the flat form off…", "the checked module elaborates whole…"
  - the freeze: a `pop()` on a function's body inside "each row is emitted…" → that test throws `TypeError`; the other 19 pass
- Regenerated artifacts: unchanged (test file only; no generator reads it)
- Flakes: none
- Evidence: commit ce92c6acf; the record above
- Deviations: none
- Open: none
- Next: a failure of the `beforeAll` now fails the whole file, also the tests that do not read the module.

### 2026-12-24T12:23Z · wf141-rev-T-P6-126 · review → review
- Did: reviewed the diff and rebased onto main without conflict. Verdict: **approved (train)**.
- Acceptance (all on the rebased tree):
  - `npx vitest run packages/translate/test/expression-chain-depth.test.ts --reporter=verbose` → exit 0, 20 passed (20), wall 15.4 s, slowest test 1.2 s, every test under the 30 s default at most 0.5 s. The file of `main` in the same worktree → exit 0, 20 passed (20), wall 90.3 s, each of the 11 extracting tests 7.3 to 9.3 s (load 22 for both). The 20 names are identical.
  - hand-applied mutants → all killed, see Probes.
  - `node scripts/check-plan.mjs` → exit 0, 826 tasks valid.
  - `TSL_CHECK_PROFILE=ci pnpm check` → not run; the merge train's (§9.1).
  - `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → exit 0. `node scripts/check-plan.mjs --touches-diff T-P6-126` → exit 0, 2 paths, all inside. Tracker diff empty.
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, in this review's own run: `heavy: REUSED npx vitest run packages/translate → exit 0, 3502 passed (3502), files 227 passed (227); record e9e48af3634e3384`.
  - the 8 train-bounce guard files in one `npx vitest run` → exit 0, 312 passed (312).
- Tree: b8d3dc322225e72c2e84f0745dfb84b73dffe9e7 (before this entry); base 73a3b40f08ccce5779db7b16d45eb7a0e4f086be
- Baseline-only: not judged, no full check run
- Probes: 7 mutants run, 7 killed, 0 survivors.
  - `FLAT_CHAIN_MIN` 8 → 7: 4 tests fail; `expr.ts` ignores `flatChains.enabled`: 2; a nullish chain emitted with `anyM`: 2; the ladder's test inverted: 4; a switch never flat: 5
  - the `beforeAll` finds no module: the 11 tests that read it fail
  - a nested field written inside "each row is emitted…": that test throws `TypeError`, the other 19 pass
  - the module holds no `Map`, no `Set` and no unfrozen object, so the freeze is complete
  - caches keyed by node identity (`TAKEN_READS` and others) do not leak between tests: for the four `flat`/`checked` modes, in three orders, the files and declaration outcomes of the shared module equal those of a fresh extraction
- Regenerated artifacts: none listed (R4 does not apply)
- Flakes: none
- Evidence: the commands above
- Deviations: none
- Open: none
- Next: the merge train.

train: ready

### 2026-12-24T12:27Z · wf141-rev-T-P6-126 · review → review
- Did: `main` moved during the review (T-P6-124 merged: `scripts/**`, `tests/load-flakes.test.ts`, `vitest.config.ts`); rebased again without conflict and repeated the pre-merge gate. Verdict unchanged: **approved (train)**.
- Acceptance (at base 988b68cb7):
  - `npx vitest run packages/translate/test/expression-chain-depth.test.ts` → exit 0, 20 passed (20), 9.8 s
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, run in full: 3502 passed (3502), 227 files; record 37e3ea3e9354c062
  - the 8 train-bounce guard files → exit 0, 312 passed (312)
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-126` → exit 0 each
- Tree: d097ae393a7522e47f42ec66c3538c9a6321c666 (before this entry); base d7a050432a04b3b7990082cc049e314fc2856f09, which adds only plan files (T-P6-130 filed) to the base tested
- Baseline-only: not judged, no full check run
- Probes: those of the entry above; no hunk of this task changed in the rebase
- Regenerated artifacts: none listed
- Flakes: none
- Evidence: the commands above
- Deviations: none
- Open: none
- Next: the merge train.

train: ready

### 2026-12-24T13:06Z · wf141-train-1 · review → done
- Did: carried by the merge train (PROTOCOL §9.1), position 1 of 2 (T-P6-126, T-P6-105) on `main` f7d8b01fe. No conflict, no code change by the train.
- full gate: train wf141-train-1, `node scripts/heavy.mjs --kind full --train -- env TSL_CHECK_PROFILE=ci pnpm check` → exit 0, `run-check: all steps passed`; vitest 18612 passed, 3 failed (18615), the 3 being KNOWN-FAILURE. Run once on the top of the stack (ce81f67e0), which ticks the `pnpm check` line.
- Baseline-only: yes (the 3 known `evaluate-decision.differential` tests)
- Regenerated artifacts (R4): none listed by a carried task, none changed.
- Flakes: none (no `LOAD-FLAKES` block).
