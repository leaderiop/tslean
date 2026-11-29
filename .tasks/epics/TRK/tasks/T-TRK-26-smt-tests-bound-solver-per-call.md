---
id: T-TRK-26
title: "The remaining smt and cli tests that run a real Z3 solve or re-solve pass an explicit solver bound from one shared test constant, so Z3 `unknown` at high load cannot flake them and a real `unknown` is still a failure"
phase: TRK
lane: smt
status: done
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
- [x] `pnpm vitest run packages/smt/test/review-soundness.test.ts packages/smt/test/plan.test.ts packages/smt/test/early-return.test.ts packages/smt/test/replay-rules.test.ts packages/smt/test/reify.test.ts packages/smt/test/fraction-value.test.ts packages/smt/test/encode-flows.test.ts packages/smt/test/replay-inputs.test.ts packages/cli/test/smt-differential.test.ts` exit 0, 5 of 5 (cite the exit code and `uptime`).
- [x] With `SOLVER_TIMEOUT_MS = 1` the same command exits non-zero and the named tests fail with `unknown` (a real `unknown` is not masked).
- [x] Under load of at least 180 (or the highest the machine reaches, stated), the changed files pass 3 of 3, and the old default fails at least one test, or the handoff states it did not.
- [x] No touched test calls the solver without an explicit `timeoutMs` (step 5, cite the `rg` output).
- [x] `pnpm typecheck:packages` exit 0; `node scripts/check-plan.mjs` exit 0.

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

### 2026-11-29T11:50Z · wf-impl-T-TRK-26 · claimed → review
- Did: new `packages/smt/test/support/solver-bound.ts` exporting `SOLVER_TIMEOUT_MS = 30_000` (T-TRK-22's measurement and load in the comment) and `SOLVER_TEST_TIMEOUT_MS = 120_000` (literal, 4x the bound, with the rule "vitest timeout > bound x worst number of solver calls; the 30_000 unit default is not enough"). Call sites changed (file: count): replay-inputs: local constant replaced by the import, 5 per-test `60_000` -> `SOLVER_TEST_TIMEOUT_MS`, no behaviour change; review-soundness: 1 (`spec()` helper, covers 8 tests), 8 timeouts 60_000 -> 120_000; plan: 5 `solveQueries`, 5 timeouts 30000 -> 120_000 (the 3 pure `planQueries` tests untouched); early-return: 9 `solveQueries` + 1 `replayCounterexample`, 9 timeouts 60_000 -> 120_000; replay-rules: 36 `replayCounterexample` (all, for uniformity; only the 4 `exact: false` re-solving tests reach the solver and they keep their 120_000); reify: 13 `replayCounterexample` + 1 `runCheck` (the "runCheck applies its timeout parameter" test), the re-solving `exact: false` test and the runCheck test raised from the 30_000 default to 120_000; fraction-value: 1 `runCheck` (2nd argument), timeout 60_000 -> 120_000; encode-flows: 2 `solveQueries`, 2 timeouts 60_000 -> 120_000; cli smt-differential: keeps its own `SOLVER_TIMEOUT_MS = 60_000` (comment says why), adds it to the `replayCounterexample` options; its 180_000 stays. No retry loop; no assertion changed; no `packages/smt/src`, `scripts/`, `vitest.config.ts` change.
- Idle timings (3 runs each, before the edit, `pnpm exec vitest run <file>`; slowest test / wall; 1-min load 30 to 50 from other agents): review-soundness 816/392/467 ms (wall 11.9/3.3/5.0 s); plan 475/453/371 ms; early-return 557/411/413 ms; replay-rules 286/288/284 ms; reify 163/240/128 ms; fraction-value 187/198/181 ms; encode-flows 187/229/230 ms; replay-inputs 1385/1335/1344 ms; smt-differential 394/432/403 ms (wall 14.0/12.7/12.3 s). Logs: worktree `.tmp/idle-smt.txt`.
- Acceptance:
  - the 9-file `pnpm vitest run ...` command (exact list of the criterion): exit 0, 5 of 5, 248 passed each (9 files), wall 13 to 17 s, load average 1-min 31.0 -> 25.1 over the 5 runs.
  - Mutation 1 (`SOLVER_TIMEOUT_MS = 1` in the helper and in smt-differential): exit 1, 107 failed / 141 passed; 160 occurrences of `timeout after 1ms`, 0 vitest "timed out" messages. Named: review-soundness "a let in a branch does not leak into the enclosing scope" -> `expected { name: 'spec', kind: 'unknown', ... } to match object { kind: 'counterexample', exact: true }` (all 8 fail); plan "finds the counterexample for a wrong ensures" -> `expected { name: 'spec', kind: 'unknown', ... }` (4 of 5 solver tests fail); early-return "finds the early-return counterexample exactly, and replay refutes it" -> same `kind: 'unknown'` (8 of 9 fail); replay-rules re-solve "outside, failed and a satisfied ensures are each skipped; the first throw confirms with the rounds counted" -> `expected false to be true` (the re-solve answers unknown, no round; all 4 re-solve tests fail); encode-flows control test -> `expected [ 'unknown', 'unknown' ] to include 'bounded'`; replay-inputs 4 of 6 fail as in T-TRK-22; smt-differential 76 fail, e.g. `earlyReturn/spec: pinned exact, got unknown (timeout after 1ms)`. Passing at 1 ms, justified: plan "never reports bounded when unsupported forms truncate", early-return "an unsupported form inside a branch makes the query unknown" and encode-flows "a function whose only defect is a mismatched record slot ... has no BOUNDED verdict" never reach Z3 (unsupported forms short-circuit to `unknown` in 1 ms) and assert unknown / not-bounded by design; fraction-value "Z3 reads a literal back" and reify "runCheck applies its timeout parameter" are decided by Z3 inside 1 ms (constants equal to literals; contradictory Int bounds), and their assertions (`status` toBe "sat"/"unsat") reject `unknown`; reify "confirms a no-fail counterexample only when ..." makes 0 re-solve rounds at 1 ms AND at 30_000 ms (throwaway probe: `refinements` undefined both times), and asserts unconfirmed either way; replay-rules' other 55 tests use scripted targets with exact or `refine: 0` models (no solver); smt-differential's 23 passing cases are unpinned rows or non-solver tests (the harness records `unknown` rows unless a case pins a verdict).
  - Load (mutation 2): 110 `nice -n 19 yes` loaders I started (pids 525054..525164, killed by pid, 0 left), the 9-file command run `nice -n 19`. The machine plateaued at a 1-min load of about 160 (highest reached 186.2), not 180 at the start of every run. Old behaviour (the 9 files as on `main`, i.e. 5000 ms default): 3 of 3 exit 0, 248 passed, load at start/end 158.6/144.0, 144.0/152.3, 152.3/143.7, wall 177/280/311 s. This change: 3 of 3 exit 0, 248 passed, load 143.7/158.1, 158.1/186.2, 186.2/156.8, wall 255/436/267 s. The old default did NOT fail any test here (as for T-TRK-22's reviewer at 94 to 189); the evidence for non-masking is mutation 1.
  - Step 5: `git grep -n -E "solveQueries\(|runCheck\(|replayCounterexample\(" HEAD -- <touched files>`: 74 hits, 71 with `SOLVER_TIMEOUT_MS` on the line; the 3 others read: smt-differential:934 and replay-rules:472 are multi-line calls whose options lines carry `timeoutMs: SOLVER_TIMEOUT_MS`; replay-inputs:132 is `refine: 0` with no re-solve (untouched, as T-TRK-22 left it).
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` exit 0 (518 tasks valid, 2 warnings: the two trackers are stale on a branch, as expected).
- Tree: commit f869ee7a (implementation) on top of 27131004 (in-progress) on base caa941ed (main at worktree creation).
- Baseline-only: not applicable (cheap gate only; the diff touches no path for which §7 requires the full run: test files only).
- Probes: mutation 1 (bound 1 ms): killed, survivors listed and justified above. Mutation 2 (old 5000 ms default under load about 160): not killed, the old default passed 3 of 3 at the load reached.
- Regenerated artifacts: unchanged (none touched). No generator `--check` needed (no translator, tsir or schema change).
- Flakes: none observed.
- Evidence: logs in the worktree `.tmp/` (untracked): `idle-smt.txt`, `acc-change.txt`, `load-run.txt`, `logs/mut1-verbose.log`.
- Deviations: (1) `replayCounterexample` gets `timeoutMs` on every call in replay-rules and reify (the task accepts this for uniformity); per-test timeouts were raised only for tests that can reach the solver. (2) `SOLVER_TEST_TIMEOUT_MS` is the literal 120_000, not `4 * SOLVER_TIMEOUT_MS`, so mutation 1 does not shrink vitest's timeout to 4 ms. (3) Guard: not added; it would need `tests/vitest-projects.test.ts`, outside `touches`, and a one-line regex cannot see multi-line calls. The discipline is by review only. (4) reify's `runCheck` test (:374) was bounded too (it is in a touched file and runs Z3), though the task's Why list did not name it.
- Open: T-RUN-10's new `string-bound.test.ts` should import `SOLVER_TIMEOUT_MS`/`SOLVER_TEST_TIMEOUT_MS` from `packages/smt/test/support/solver-bound.ts` when it is claimed. The load criterion stays unreproduced: at load 144 to 186 the 5000 ms default did not fail.
- Next: the reviewer re-runs the 9-file command and mutation 1 (set both constants to 1).

### 2026-11-29T13:40Z · wf-rev-T-TRK-26 · review → done
- Reviewed: `git diff main...HEAD` (3 commits, 11 files, all in `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing). Every `solveQueries`/`runCheck`/re-solving `replayCounterexample` call in the touched files passes `SOLVER_TIMEOUT_MS`; the only unbounded hit (`replay-inputs.test.ts:132`) is `refine: 0`, which never re-solves (`reify.ts:621,632`: only `exact === false` with `refine > 0` re-solves). The re-solving tests in replay-rules (:300, :311, :434, :491) keep 120_000 (3 rounds x 30_000 < 120_000). No `packages/smt/src`, `scripts/`, `vitest.config.ts` change; no assertion changed; no retry. Deviations 1-6 accepted: (1) is allowed by the Deliverables; (2) the literal keeps mutation 1 meaningful (my probe below); (3) the guard is optional and its file is outside `touches`; (4) the reify runCheck test runs Z3 in a touched file (my mutation 1 run fails it at 1 ms, so it is a real solver call); (5) reproduced below; (6) is the `refine: 0` case above.
- Acceptance (re-run by me):
  - 9-file `pnpm vitest run ...` command: exit 0, 5 of 5, 248 passed each; 1-min load 36.2 -> 20.4 over the 5 runs.
  - Mutation 1 (`SOLVER_TIMEOUT_MS = 1` in the helper and in smt-differential): exit 1, 106 failed / 142 passed, 160 `timeout after 1ms`, 0 vitest timeouts. Per file failed: review-soundness 8/8, plan 4 (+4 pure/unsupported pass), early-return 8, replay-rules 4 (the 4 re-solve tests), reify 1 (`runCheck applies its timeout parameter`: `expected 'unknown' to be 'unsat'`; the implementer saw it decided within 1 ms, so it is borderline at 1 ms, and either way the assertion rejects unknown), encode-flows 1, replay-inputs 4, smt-differential 76. The survivors match the implementer's justified list (no solver, or a solver call that is unsupported or decided within 1 ms with an assertion that rejects `unknown`).
  - Load: 110 `nice -n 19 yes` loaders I started (pids 1335244..1335358, killed by pid, 0 left), 9 files run `nice -n 19`. The highest 1-min load reached was 94 to 128 (not 180). Change: 3 of 3 exit 0, 248 passed (load 93.5/118.6, 118.6/121.8, 121.8/125.0). Old 5000 ms default (branch diff reverse-applied, then restored): 1 of 1 exit 0, 248 passed (load 125.0/128.2). The old default did not fail, as for the implementer and T-TRK-22's reviewer, so non-masking rests on mutation 1 (reproduced).
  - `rg` step 5: the same 74 hits; 71 carry `SOLVER_TIMEOUT_MS` on the line, smt-differential:934 and replay-rules:472 carry it on their options line, and replay-inputs:132 is `refine: 0`.
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (518 valid, 2 stale-tracker warnings, as expected on a branch).
- Mutations: M1 bound = 1 ms: killed (above). M2 `SOLVER_TEST_TIMEOUT_MS = 1` (7 smt files): 31 of the 32 uses fail with `Test timed out in 1ms`, so every raised per-test timeout reads the constant (one test finishes inside 1 ms). M3 old default under load 94 to 128: not killed (the old default passes too; stated, not reproducible here).
- Rebase: the branch was already on main caa941ed (`git rebase main`: up to date). R4: no regenerated artifact listed or changed.
- Full gate: `TMPDIR=$PWD/.tmp pnpm check` once on 3a4ceb19+this entry's parent tree: exit 1, vitest 4 failed / 10339 passed; every other step ok (49-90 included). Failures: the 3 known `evaluate-decision.differential` tests, plus `packages/translate/test/oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)" (`sumUpTo(+Inf) -> {"fail":"unsafeNumber"}` after 5000 ms). Re-run alone (§11.10) at load 4.2 -> 3.8: fails again, deterministically. It is NOT caused by this task: `git diff main HEAD` outside `packages/smt/test`, `packages/cli/test/smt-differential.test.ts` and this file is empty, so every file the oracle test reads is byte-identical to main; T-BLT-24's implementer recorded the same failure on main independently. It is a pre-existing regression on main, reported to the orchestrator for its own task.
- baseline-only: no (3 known + 1 pre-existing on main, unrelated to this diff, explained above).
- Open: the oracle `sumUpTo(+Inf)` regression on main needs its own task (it is not this task's scope). T-RUN-10's `string-bound.test.ts` should import `support/solver-bound.ts`.
- Main moved (T-BLT-24 merged, e965e8bb: `packages/front`, `packages/tsir` only, nothing in smt or cli): rebased onto e965e8bb, re-ran per §9 "If main moved": `pnpm typecheck:packages` exit 0; `gen-tsir-goldens.mjs --check` 48 byte-identical; `gen-corpus-lean.mjs --check` 129 byte-identical; `pnpm vitest run packages/front packages/tsir` 106 files / 7402 passed; the 9-file acceptance command 248 passed; `node scripts/check-plan.mjs` exit 0 (load 2.2 -> 6.0). No full re-run: the new commits do not touch this task's packages.
