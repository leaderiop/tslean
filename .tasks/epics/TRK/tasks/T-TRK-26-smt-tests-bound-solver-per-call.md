---
id: T-TRK-26
title: "The remaining smt and cli tests that run a real Z3 solve or re-solve pass an explicit solver bound from one shared test constant, so Z3 `unknown` at high load cannot flake them and a real `unknown` is still a failure"
phase: TRK
lane: smt
status: in-progress
owner: wf-impl-T-TRK-26
claimed_at: 2026-11-29T10:00:53Z
size: S
priority: normal
depends_on: [T-TRK-22, T-PIPE-07]
human_gate: null
touches:
  - "packages/smt/test/support/solver-bound.ts"
  - "packages/smt/test/replay-inputs.test.ts"
  - "packages/smt/test/review-soundness.test.ts"
  - "packages/smt/test/plan.test.ts"
  - "packages/smt/test/early-return.test.ts"
  - "packages/smt/test/replay-rules.test.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/smt/test/fraction-value.test.ts"
  - "packages/smt/test/encode-flows.test.ts"
  - "packages/cli/test/smt-differential.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T26]
fulfils: []
relates: [T-TRK-02, T-TRK-06, T-TRK-22, T-TRK-24, T-TRK-25]
---

# T-TRK-26 — The solver bound of the remaining smt and cli tests

> **Filed 2026-10-07 under PROTOCOL §6.5** from the T-TRK-22 handoff ("Open") and its review (finding b). **Checked first:** T-TRK-22 (done) bounded only `packages/smt/test/replay-inputs.test.ts`; T-TRK-24 covers `drt/tsrunner.test.ts`, T-TRK-25 covers `cli/test/report.test.ts` only; no TRK task touches the files below, so this is a new task, not an amendment. **Open tasks touching these files:** `rg` over the `touches` of every non-done task finds only T-PIPE-07 (`packages/cli/test/smt-differential.test.ts`), so `depends_on: [T-PIPE-07]` is the V8 order. T-OUT-10 (`names.test.ts`) and T-RUN-10 (`string-bound.test.ts`, new file) touch smt test files this task does not edit (`names`, `precision` and `fraction-order` already pass `timeoutMs: 60_000`; `check-isolation.test.ts` deliberately uses `:timeout` and stays as it is). `depends_on: [T-TRK-22]` is the order on `replay-inputs.test.ts` (done; kept so the edge is explicit). T-RUN-09, T-CLAIM-09 and T-CLAIM-10 touch no file listed here (checked), and T-TRK-25 touches `report.test.ts` only; no edge to them.

## Goal
Every test in the files listed under `touches` that runs a real Z3 solve or re-solve gives the solver an explicit `timeoutMs` from one shared test constant (no call keeps the 5000 ms default), the per-test vitest timeouts sit above it, and `pnpm vitest run` of those files passes at a 1-minute load average of 180 or more and still fails when the solver truly cannot decide.

## Why
`solveQueries` (`packages/smt/src/solve.ts:206`), `replayCounterexample`'s block-and-re-solve rounds (`reify.ts:620-632`, `options.timeoutMs ?? 5000`) and `runCheck(script, timeoutMs = 5000)` (`check.ts:99`) default to 5000 ms. At load about 180 Z3 answers `unknown` inside that bound and the test fails with a non-REFUTED verdict, although the vitest per-test timeout is never reached (finding T21; T-TRK-22 reproduced it 3 of 3 at load 178 to 222). T-TRK-22 fixed one file. The same class of call remains in:
- `review-soundness.test.ts:58` (`spec()` helper, 8 tests);
- `plan.test.ts:129-167` (5 `solveQueries` tests, per-test timeout 30000);
- `early-return.test.ts` (`solveQueries` at :98-189 in 10 tests and `replayCounterexample` at :107);
- `replay-rules.test.ts` (38 `replayCounterexample` calls; the default `refine` re-solves for every havoc model, `exact: false` at :288, :304, :424, :486);
- `reify.test.ts` (18 calls; the `exact: false` case at :345 re-solves);
- `fraction-value.test.ts:93-105` (`runCheck` of a fraction-literal script);
- `encode-flows.test.ts:215-225` (`solveQueries`);
- `smt-differential.test.ts:918` already bounds `solveQueries` (`SOLVER_TIMEOUT_MS = 60_000`) but `replayCounterexample` at :931 has no `timeoutMs`, so its re-solves keep 5000 ms.

## Findings addressed
- T26 (new): closed in full (it generalises T21 to every remaining Z3-running test file).

## Decision
- D-01: a bound is on a hang, never a way to hide a wrong result (T-TRK-02's pitfall, restated by T-TRK-22). No new decision.

## Read first
- T-TRK-22's file, handoff and review (the mechanism, the measurements, finding (a): the bound is per solver call, not per test).
- `packages/smt/src/solve.ts` (`SolveOptions.timeoutMs`), `reify.ts:595-660` (`ReplayOptions.timeoutMs`, `REFINE_ROUNDS = 3`), `check.ts:99`.
- `vitest.config.ts:137-160` (the table of timeouts; the unit project default is 30_000 ms) and `tests/vitest-projects.test.ts` rule (e).
- The test files above, and `packages/smt/test/support/` (`in-process-target.ts`, `scripted-target.ts`).

## Deliverables
- **One shared helper**, new `packages/smt/test/support/solver-bound.ts`, exporting `SOLVER_TIMEOUT_MS = 30_000` (the T-TRK-22 value, justified in one comment by T-TRK-22's measured idle solve time and the load at which 5000 ms failed) and `SOLVER_TEST_TIMEOUT_MS`, the per-test vitest timeout for a test that makes solver calls (at least 4 times `SOLVER_TIMEOUT_MS`, so a test with several calls, such as spec + no-fail + two localization re-runs, does not hit vitest's timeout before the solver's own bound; 120_000). A comment states the rule: the vitest timeout must exceed the bound times the number of solver calls the test makes at worst, and the unit project default of 30_000 ms is NOT enough for a 30_000 bound.
- `packages/smt/test/replay-inputs.test.ts`: import `SOLVER_TIMEOUT_MS` from the helper in place of its local constant (value unchanged; its 60_000 per-test timeouts stay or move to the shared constant). No behaviour change.
- Each file under `touches`: every `solveQueries` call passes `{ timeoutMs: SOLVER_TIMEOUT_MS }`, every `replayCounterexample` call whose model can re-solve (any call that is not `refine: 0` and not statically exact) passes `timeoutMs: SOLVER_TIMEOUT_MS` in its options (passing it on all calls is accepted, for uniformity), and the `runCheck` of `fraction-value.test.ts` passes it as its second argument. Every test that makes such a call has a per-test vitest timeout of at least `SOLVER_TEST_TIMEOUT_MS` (raise `plan.test.ts`'s 30000, `reify.test.ts`/`replay-rules.test.ts` tests that sit on the 30_000 default, and any shorter override; leave the longer ones, 120_000 and 180_000, as they are). `smt-differential.test.ts` keeps its own 60_000 solver constant if it is already at least `SOLVER_TIMEOUT_MS` (it cannot import smt's `test/support` across packages), and adds that constant to its `replayCounterexample` options; its per-test 180_000 stays.
- No retry-on-`unknown` loop anywhere. Every assertion is unchanged; a genuine `unknown` that persists at the bound still fails the same assertion.
- **Guard (optional, only if cheap):** if a one-line check can fail when a listed test file calls `solveQueries(` without `timeoutMs` (for example in `tests/vitest-projects.test.ts`), add it; otherwise record in the handoff that the discipline is by review only. Do not add a source-side seam.
- The handoff records: the list of call sites changed (file, count), idle times of the slowest test of each file (3 runs, with `uptime`), the load measurement, and the mutation results below.

## Interface
Test-only; one new file under `packages/smt/test/support/`. No `packages/smt/src`, no `scripts/` and no `vitest.config.ts` change (the per-test timeouts are set in the tests).

## Instructions
1. Time each touched file at idle (`pnpm vitest run <file>`), 3 runs; record `uptime`.
2. Add the helper and the bounds; run every touched file 5 times.
3. **Mutation 1 (non-masking):** set `SOLVER_TIMEOUT_MS = 1`. Every solver-running test of the touched files that asserts a verdict must fail with a non-pass verdict (`unknown`, "timeout after 1ms"); cite names and messages for at least `review-soundness`, `plan`, `early-return`, and one `replay-rules` re-solve test. If a test passes at 1 ms, it either does not reach the solver or its assertion accepts `unknown`: list it and justify it.
4. **Mutation 2 (the old default fails under load):** with 110 `nice -n 19 yes` loaders YOU start (kill each by pid, never `pkill`, never by pattern; confirm 0 left), run the touched files `nice -n 19` at 1-minute load of at least 180 with the old behaviour (bounds removed, back to 5000 ms) and with the change; record which tests fail with the old default and that all pass with the change. If the old default does not fail for any file, say so (T-TRK-22's reviewer did not reproduce it at load 94 to 189) and rely on mutation 1.
5. Confirm no test of the touched files still calls the solver on the 5000 ms default: `rg -n "solveQueries\(|runCheck\(|replayCounterexample\(" <touched files>` and read each hit.

## Tests replaced (deleted / moved)
- **New:** none. **Deleted:** none. **Kept:** every assertion of every file, unchanged.

## Acceptance criteria
- [ ] `pnpm vitest run packages/smt/test/review-soundness.test.ts packages/smt/test/plan.test.ts packages/smt/test/early-return.test.ts packages/smt/test/replay-rules.test.ts packages/smt/test/reify.test.ts packages/smt/test/fraction-value.test.ts packages/smt/test/encode-flows.test.ts packages/smt/test/replay-inputs.test.ts packages/cli/test/smt-differential.test.ts` exit 0, 5 of 5 (cite the exit code and `uptime`).
- [ ] With `SOLVER_TIMEOUT_MS = 1` the same command exits non-zero and the named tests fail with `unknown` (a real `unknown` is not masked).
- [ ] Under load of at least 180 (or the highest the machine reaches, stated), the changed files pass 3 of 3, and the old default fails at least one test, or the handoff states it did not.
- [ ] No touched test calls the solver without an explicit `timeoutMs` (step 5, cite the `rg` output).
- [ ] `pnpm typecheck:packages` exit 0; `node scripts/check-plan.mjs` exit 0.

## Pitfalls
- A bound of 30_000 with a vitest per-test timeout of 30_000 (the unit default) lets vitest's timeout fire first and hides the `unknown`; every test on the bound needs the larger per-test timeout.
- The bound is per solver call: a test with N calls can take N times as long before it fails. That is why the per-test timeout is a multiple, and why a pathological chain fails (with a vitest timeout message), it never passes.
- `plan.test.ts` has pure `planQueries` tests without a solver; leave those alone.
- `smt-differential.test.ts` is in a different package: do not import `packages/smt/test/support` from it (the `cli` tests import `@ts-lean/smt` only).
- Do not widen `check-isolation.test.ts`: its `:timeout` use is deliberate.

## Out of scope
- `packages/smt/src` defaults (the 5000 ms default stays for production); `names`, `precision`, `fraction-order` (already bounded) and `check-isolation` (deliberate); `string-bound.test.ts` (T-RUN-10, new file: it should import the helper at its own claim, note it in the handoff); the vitest per-test timeout table in `vitest.config.ts`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-TRK-26-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.
