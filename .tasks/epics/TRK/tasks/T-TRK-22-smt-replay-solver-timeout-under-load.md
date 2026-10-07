---
id: T-TRK-22
title: "The smt replay-inputs NaN-counterexample test bounds its solver per test, so Z3 `unknown` at high load cannot flake it and a real `unknown` is still a failure"
phase: TRK
lane: smt
status: done
owner: T-TRK-22-impl
claimed_at: 2026-10-07T13:27:15Z
size: S
priority: normal
depends_on: [T-TRK-06, T-RUN-05]
human_gate: null
touches:
  - "packages/smt/test/replay-inputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T21]
fulfils: []
relates: [T-TRK-02, T-TRK-06, T-RUN-05]
---

# T-TRK-22 — The NaN-counterexample test's solver bound

> **Filed 2026-10-05 under PROTOCOL §6.5.** T-TRK-06 (done) fixed only the vitest per-test timeouts of the `gherkin` project; T-TRK-02 raised `unit` and `spawning`. Neither touches the solver's own `timeoutMs`. `depends_on: [T-RUN-05]` is the V8 order on `replay-inputs.test.ts`.

## Goal
`packages/smt/test/replay-inputs.test.ts` ("a * a + b * b + 1 with only ensures __result > 0: the NaN counterexample is REFUTED") passes at machine load of about 180, and still fails when the solver truly cannot decide.

## Why
`refute(...)` in that file solves with the default `timeoutMs` of 5000 ms (`packages/smt/src/solve.ts:206`; `reify.ts:620` for re-solves). At load about 180 Z3 returns `unknown` inside that bound, the verdict is not `REFUTED`, and the test fails, although the per-test vitest timeout is 60 s and is never reached. The failure passes when re-run alone: a load flake (T21).

## Findings addressed
- T21 (new): closed in full.

## Decision
- D-01: a bound is on a hang, never a way to hide a wrong result (T-TRK-02's pitfall stays). No new decision.

## Read first
- `packages/smt/test/replay-inputs.test.ts` (`refute` helper and the test at :94), `packages/smt/src/solve.ts` (`timeoutMs`), `packages/smt/src/reify.ts:620-660`.
- T-TRK-02's handoff on load-bound timeouts; T-RUN-05's text (it also edits this file).

## Deliverables
- `packages/smt/test/replay-inputs.test.ts`: the `refute` helper passes an explicit, generous `timeoutMs` (justified in a comment by the measured solve time at idle and the load at which 5000 ms failed; 30_000 unless the measurement says otherwise) for every test in the file, or this test only, and the vitest per-test timeout stays above it. No retry-on-`unknown` loop: an `unknown` that persists at the generous bound must still fail the test (the assertion on `evidence.verdict` stays; if a retry is chosen instead it retries ONCE with a larger bound and asserts that the second `unknown` fails).
- The handoff records: idle solve time (3 runs), the load average when it was measured, and one run at load of at least 100 if the machine allows (otherwise a stated simulation: the bound set to 1 ms must make the test fail with `unknown`, proving a real `unknown` is not masked).

## Interface
Test-only; no `packages/smt/src` change.

## Instructions
1. Time the test at idle; record `uptime`.
2. Add the explicit bound; run the file 5 times.
3. Mutation: set the bound to 1 ms (the test must fail with a non-REFUTED verdict, not pass); remove the bound (back to 5000 ms, behaviour unchanged at idle).

## Tests replaced (deleted / moved)
- **New:** none. **Deleted:** none. **Kept:** every assertion of the file, unchanged.

## Acceptance criteria
- [x] `pnpm vitest run packages/smt/test/replay-inputs.test.ts` exit 0 (cite the exit code and `uptime`).
- [x] With `timeoutMs: 1` the NaN test exits non-zero (a real `unknown` is not masked).
- [x] `node scripts/check-plan.mjs` exit 0.

## Out of scope
- Changing the solver default in `packages/smt/src`; other smt test files (list any that show the same flake in the handoff and file them).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T13:40Z · T-TRK-22-impl · claimed → review
- Did: `packages/smt/test/replay-inputs.test.ts` only. New `SOLVER_TIMEOUT_MS = 30_000` (with a comment citing the measured idle solve time and the load at which 5000 ms failed); `refute` passes it as `timeoutMs` to `solveQueries` and to `replayCounterexample` (the re-solve bound; unused for an exact counterexample, set so no solver call in the helper keeps the 5000 ms default). Applies to every test that uses `refute`. No retry loop: an `unknown` that persists makes `refute` throw "expected a counterexample", unchanged assertion. The per-test vitest timeouts of the file stay 60_000 ms, above the 30_000 ms bound (project `unit` default is 30_000 in vitest.config.ts; the file's own 60_000 overrides were already there). Every other assertion is untouched. No `packages/smt/src` change; no tracker edited on the branch.
- Measurements: `solveQueries` of the NaN test (temporary timing probe, removed): 2561, 2115, 2250 ms at load average 15.3 / 14.5 / 14.5 (1 min). Whole NaN test at idle: 2065, 1980, 1906 ms at load 19.7 / 18.9 / 18.5.
- Acceptance:
  - `pnpm vitest run packages/smt/test/replay-inputs.test.ts` exit 0, 6 passed, run 5 times in a row at load average 13.6 to 14.8 (all 6/6).
  - Mutation `timeoutMs: 1` (`SOLVER_TIMEOUT_MS = 1`): `pnpm vitest run packages/smt/test/replay-inputs.test.ts` exit 1; the NaN test fails with `expected a counterexample, got {"name":"spec","kind":"unknown","reason":"timeout after 1ms"}` (3 further refute-based tests fail the same way; 2 pass). A real `unknown` is not masked.
  - Real load: 110 `nice -n 19 yes` loaders (pids 7508..7653, killed by pid, 0 left), `-t "NaN counterexample"` run `nice -n 19`. Bound 5000 ms (the old behaviour): 3 of 3 runs exit 1, load average 178.8 / 205.5 / 221.7, `unknown ... (timeout 5000ms or undecided)`, test 11.2 to 11.4 s. Bound 30_000 ms (this change): 3 of 3 runs exit 0, load average 216.4 / 229.3 / 231.6. Reproduces T21 and shows the fix at load >= 200.
  - `node scripts/check-plan.mjs` exit 0 (454 tasks valid).
  - Cheap gate: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `pnpm vitest run packages/smt/test/replay-inputs.test.ts tests/vitest-projects.test.ts` exit 0 (13 tests) at load about 190 (others' agents). No generator `--check` (no translator, tsir or schema change); no full `pnpm check` (diff touches only a smt test file, none of scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain, schema.ts).
- Tree: see the commit; base `ba441fff` (the claim commit on main).
- Baseline-only: not applicable (cheap gate; full run is the reviewer's, §9).
- Probes: 2 mutations. (1) bound 1 ms: killed (NaN test and 3 others fail with `unknown`). (2) bound removed / back to 5000 ms: at idle the test passes unchanged (the 3 idle runs before the edit), and at load >= 178 it fails 3 of 3, i.e. the bound is what the test depends on; killed under load. Survivors: none.
- Regenerated artifacts: unchanged (none touched).
- Flakes: none observed with the change. Known T-TRK-15 purity race did not appear (`tests/vitest-projects.test.ts` ran, not the purity test).
- Evidence: commit on branch `tsl/T-TRK-22-smt-replay-solver-timeout`; logs under the worktree `.tmp/` (untracked).
- Deviations: none. The bound is set for every test of the file through the helper (the task allowed this test only or the whole file); the fourth test calls `replayCounterexample` directly with `refine: 0` and runs no solver call.
- Open: other smt test files call `solveQueries`/`replayCounterexample` with the 5000 ms default (review-soundness, names, plan, early-return, replay-rules, fraction-order, precision, reify, and cli smt-differential); none was observed flaking, none was measured at high load. Out of scope here; a filer should decide whether to bound them (they can fail the same way at load >= 180 if any solve takes more than about 2 s idle). No new task created by me.
- Next: reviewer re-runs `pnpm vitest run packages/smt/test/replay-inputs.test.ts` and may reproduce T21 by setting `SOLVER_TIMEOUT_MS = 5000` under load of about 200.

### 2026-10-07T13:45Z · T-TRK-22-review · review → done
- Verdict: approved. Diff is test-only (`packages/smt/test/replay-inputs.test.ts`: `SOLVER_TIMEOUT_MS = 30_000` passed to `solveQueries` and `replayCounterexample` inside `refute`; no retry; every assertion untouched; no `packages/smt/src`, no tracker edit on the branch). Branch base equals main (`ba441fff`), no rebase needed. 30_000 is below the file's 60_000 per-test timeouts and the unit project's 30_000 default is overridden per test as before.
- Acceptance re-run by the reviewer: `pnpm vitest run packages/smt/test/replay-inputs.test.ts` exit 0 (6 passed, load average 63); `node scripts/check-plan.mjs` exit 0 (454 valid; only the expected stale-tracker warning on the branch).
- Cheap gate: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `pnpm vitest run packages/smt/test/replay-inputs.test.ts tests/vitest-projects.test.ts` exit 0 (13 passed, load average about 155). No generator `--check` (no translator/tsir/schema change); no full `pnpm check` (test-only diff, per the brief).
- Mutations (reviewer): (1) `SOLVER_TIMEOUT_MS = 1`: exit 1, 4 of 6 fail with `expected a counterexample, got {"name":"spec","kind":"unknown","reason":"timeout after 1ms"}` including the NaN test; a real `unknown` is not masked. KILLED. (2) drop `timeoutMs` from the `replayCounterexample` options: exit 0, 6 passed. SURVIVOR, justified: every test in the file either confirms an exact counterexample (no re-solve) or uses `refine: 0`, so the replay-side bound is unreachable here; it is a belt for a future havoc test, not an observable. Assertions are unchanged (diff shows none touched).
- Load reproduction (reviewer, own loaders `nice -n 19 yes`, 60 then 80 pids, killed by pid after each batch, 0 left): old bound 5000 did NOT fail for me (exit 0 at load average 94 to 189, test 7 to 25 s) and new 30_000 passed; so the T21 failure was not independently reproduced here. The implementer's 3 of 3 failures at load 178 to 222 with 110 loaders stand as their evidence only. The bound is a no-op at idle and 1 ms proves non-masking; accepted.
- Findings: (a) 30_000 is per solver call, not per test: `solveOne` can make havoc, exact and localization calls, so a pathological chain of calls could exceed the 60_000 per-test vitest timeout; it still fails (not masks), only with a vitest timeout message instead of the `unknown` message. Not worth a task. (b) Gap, other smt tests on the 5000 ms default: see the final report; recommendation recorded there.
- Merge: ff-only into main under `.git/tsl-main.lock`, then both trackers regenerated.
