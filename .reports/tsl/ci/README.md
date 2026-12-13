# The GitHub `check` workflow: census of the failed runs (T-P4-22)

Every `check` run on `main` from CI's enablement (2026-12-03, H-10) to 2026-12-13 06:00 CET concluded `failure`: 24 runs, listed below. Each was classified from its full job log (`gh api repos/{owner}/{repo}/actions/jobs/<job id>/logs`; `gh run view --log` returns a truncated log for the long runs, which is where the `context canceled` lines come from). Run 46247361247 (2026-11-29, before the enablement) shows the same vitest-phase pattern and is not counted.

## What fails, and what fixes it

| # | Cause | Runs | Fix |
|---|---|---|---|
| A | **Check-step 68** (`68-test-time-budget`, T-P2-104): the three mutation-run suites against their per-test budgets. On the runner tests run 2-6x their budget at load 2-4; a test still over budget when re-run alone fails the step (lower-panic.test.ts in every such run; also alias-chains, scale-sweep, long-function-body, switch-default-only). The step aborts `pnpm check` before vitest. | 8 | **Skipped on CI** (owner decision 2026-12-13, "do not run mutation tests on ci"): the `ci` check profile (`scripts/lib/check-profile.mjs`, set by `check.yml`). Unchanged locally. |
| B | **The 20 `tests/differential/*.differential.test.ts` files** fail at module load: `Cannot find module '../../../qadi/packages/core/src/…'`. The sibling checkout `../qadi` does not exist on the runner. As a consequence the 3 listed known failures (evaluate-decision) are "missing", which the ratchet also fails. | 16 (every run that reached vitest) | `check.yml` fetches `leaderiop/qadi` (public) at the committed pin `scripts/qadi-pin.json` into `../qadi` (by sha, see "The qadi pin" below) and installs its lockfile (`--frozen-lockfile --ignore-scripts`). This also makes check-step 71 (`71-census-freshness`) replay the census on CI instead of skipping. |
| C | **Shallow clone**: `tests/census-generality.test.ts` "is the census of 11abcc5b whole" (`fatal: invalid object name '11abcc5b'`) and `tests/mutation-ledger.test.ts` "input-hash: in this repository …" (`unknown revision 4fd0090b`). | 16 and 14 | `actions/checkout` with `fetch-depth: 0`. A step names `origin/main` as a local `main` when the checkout has none (pull request, dispatched branch), for the steps that diff against `main`. |
| D | **`context canceled`, and a job of 2 h 45 min to 5 h 28 min** on every run that reached vitest. The steps before vitest take about 28 min and vitest itself 33 to 46 min (`Duration` 1994-2783 s); the rest, 1.5 to 4 h, is the runner's log pipeline: `packages/drt/test/tsrunner.test.ts` "2 MB written to stdout" makes a worker write a 2,000,000-character line, which reaches vitest's output twice, and the runner processes each such line for 45 min or more (in run 48852747329 vitest ended at 19:59 by its own clock, its last lines are stamped 22:42; the live log is cut with `context canceled` at the first of them). Not a cancellation: each job ends `Process completed with exit code 1` from the ratchet. | 16 | `run-check.mjs` echoes vitest's output through a line cap (`scripts/lib/line-cap.mjs`, 10,000 characters plus a marker naming the cut count). The JSON report the ratchet reads and the unhandled-error scan keep the whole output. |
| E | **`tests/mutation-ledger.test.ts` "wiring > stryker.config.mjs mutates exactly fullMutateScope(pkg)"**: `the iterate profile has no phase "B"`. An order dependence under `isolate: false`: `tests/mutation-gate.test.ts` leaves `stryker.config.mjs` cached as a rejected module (its iterate/B case), and the ledger test imports it without `vi.resetModules()`. Reproduced locally (`TSL_VITEST_SERIAL=1 … --sequence.shuffle.files --sequence.seed=1`). | 4 | The file is excluded on CI (it starts Stryker runs, below); the test now calls `vi.resetModules()` before the import, which fixes the order dependence locally too. |
| F | **Absolute wall-clock bounds of the scale tests** on the slower runner: `packages/front/test/scale-sweep.test.ts` "10,000 interfaces … within 20 s" (27.9-30.8 s; 21.3 s alone), "20,000 interfaces … within 20 s", and once `packages/translate/test/scale-translate.test.ts` "20,000 locals" (ratio 8.01 against 8). | 16, 8, 1 | **Filed: T-P4-23** (outside T-P4-22's touches; a bound must not be raised or dropped without a design that still fails a regression on both hosts). T-P4-22 is blocked on it for its green run. |
| G | `tests/tsl-census-readonly.test.ts` "a census run succeeds when every directory of the qadi checkout is read-only" (counts `null`: the census worker opened no module). | 1 (47159752346) | Not reproduced in the 15 later runs that reached vitest. Recorded as a watch item in T-P4-23. |

No run failed before check-step 68 or the vitest phase: every earlier step (static gates, the legacy chain, Lake builds, DRT, census, report claims) passed on the runner.

## No mutation testing on CI (owner decision 2026-12-13)

The `ci` profile (`TSL_CHECK_PROFILE=ci`, set in `check.yml`; `GITHUB_ACTIONS=true` selects it when the variable is unset) runs nothing whose work is mutation testing or its cost control. Each skip prints one line ending in "skipped on CI (owner decision 2026-12-13)", and the step summary counts skipped steps and excluded files apart. Locally (`local`, the default) nothing is skipped. `tests/run-check.test.ts` proves both sides.

| What | On CI | Why |
|---|---|---|
| check-step 68 `68-test-time-budget` | skipped | it runs the mutation-run suites against their budgets (T-P2-104) |
| check-step 65 `65-mutation`, `TSL_MUTATION=pr\|nightly` | refused, exit 2, before any Stryker run | Stryker runs |
| check-step 65, mode unset | runs | the consistency check of `stryker.config.gate.mjs` and the equivalence register: no Stryker, seconds |
| check-step 66 `66-mutation-attestation` | runs | reads and re-verifies `mutation-ledger` attestations, runs no mutant; a CI checkout has no local `mutation-ledger` branch, so it prints "no attestation" and passes |
| check-step 67 `67-mutation-policy` | runs | evaluates the policy over the attestations, runs no mutant; on CI it prints "no attestation on mutation-ledger" for each package and passes |
| `tests/drt-mutation-post-state.test.ts` | excluded | spawns `scripts/drt-mutation.mjs`, which builds the oracle once per DRT mutant |
| `tests/mutation-enumerate.test.ts` | excluded | `enumerate()` runs the enumeration worker (Stryker's planner) on `packages/tsir` |
| `tests/mutation-incremental.test.ts` | excluded | "real Stryker runs" spawn `@stryker-mutator/core` on a fixture repository |
| `tests/mutation-ledger.test.ts` | excluded | `coldRun` / `seededRerun` (Stryker) in `beforeAll` |
| `tests/mutation-runner.test.ts` | excluded | `coldRun` (Stryker) through the runner |
| `tests/mutation-timeouts.test.ts` | excluded | `coldRun` (Stryker) and the re-confirmation stage in `beforeAll` |
| `tests/mutation-gate.test.ts`, `tests/mutation-equivalents.test.ts` | run | a fake Stryker run (`runStryker`) writing a saved report; the helpers that drive step 65's scored modes pin `TSL_CHECK_PROFILE=local` (below) |
| `tests/stryker-coverage-copy.test.ts` | runs | evaluates the vitest runner's setup file with stand-in hooks; no process |
| `tests/stryker-lean-skip.test.ts` | runs | starts vitest and Lean, never Stryker |
| `packages/drt/test/mutation.test.ts` | runs | the pure enumeration and judging of DRT mutants |
| `packages/translate/test/mutation-*.test.ts`, `packages/front/test/mutation-*.test.ts` | run | ordinary tests (written to kill mutants) |
| nightly `mutation-liveness` job | unchanged | it only reads the ledger |

A whole excluded file is excluded, its pure tests included; they all run in a local `pnpm check`. `tests/run-check.test.ts` scans every test file and requires the set of files that start Stryker, a ledger run, an enumeration or a DRT mutant run to equal the excluded list, so a new such file fails that test until it is listed.

**Scored step-65 modes over a fake run stay on CI with the local profile.** The dispatched run 49077103976 (branch head 52fe868da, 71 min, no `context canceled`) failed the ratchet with 16 unexpected failures: 2 in `packages/front/test/scale-sweep.test.ts` (cause F, T-P4-23) and 14 caused by this task: 4 in `tests/mutation-equivalents.test.ts` ("the register in the scores (T-P2-109)") and 10 in `tests/mutation-gate.test.ts` ("check-step 65 prints both scores and breaks on the strict one", incl. its `TSL_MUTATION_PLAN` cases). Each failed on an empty `console.log` capture: they call step 65's `run()` in process with `TSL_MUTATION=nightly|pr` and an injected `runStryker` that writes a saved report, and on the runner (`GITHUB_ACTIONS=true`, `TSL_CHECK_PROFILE=ci`) the step now refuses those modes with exit 2 before scoring. These tests start no Stryker; they test the scoring, the strict score, the equivalence register and the plan denominator over saved reports. Both files also hold many tests of the consistency check and the register that must run on CI, so neither is excluded whole: the two helpers that set the scored mode (`nightly` in mutation-gate, `step` in mutation-equivalents) stub `TSL_CHECK_PROFILE=local`, the only change. Reproduced locally: `TSL_CHECK_PROFILE=ci npx vitest run tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts` → 14 failed, 100 passed without the stub; 114 passed with it (also with `GITHUB_ACTIONS=true`). `tests/run-check.test.ts` requires every kept test file that stubs a non-empty `TSL_MUTATION` and injects `runStryker` to be exactly these two and to pin the local profile. The excluded list is unchanged.

## The qadi pin is on qadi's `main` (T-P4-24)

The pin is `e0365e0d09fcf514a3e2898b17e370cc483dd0ff` (tree `f4204e90c62c3c41e26e40f80660d3c27b68396b`), the squash merge of qadi pull request 153 on 2026-11-09. It is on qadi's `main` (`gh api repos/leaderiop/qadi/compare/e0365e0d…...main`, 2026-12-13: `ahead`, `behind_by` 0, `ahead_by` 22), so any fetch of `main` reaches it.

Until T-P4-24 the pin was `a3ac039aae19539c82038714fbed16685dc96f84`, the head of pull request 153's branch `arch-wave-5`, which was deleted on origin after the squash merge. That commit was on no branch, reachable only through `refs/pull/153/head`; a plain `git clone` fetches no pull ref, so the first dispatched run on the T-P4-22 branch, 49076696779, failed after 25 s in "Check out the pinned qadi sibling" with `fatal: unable to read tree (a3ac039aae19539c82038714fbed16685dc96f84)`. T-P4-22 switched the step to a fetch by sha, which held only while the pull ref stayed reachable.

Both commits have the **same tree** `f4204e90…`, so the move changes no measured source: `node scripts/qadi-pin.mjs e0365e0d…`, then the three census files regenerated at the new pin. `.reports/tsl/census/qadi.json` and `.reports/pilot/qadi-census.json` change only in the recorded sha. `.reports/tsl/census/qadi-e2e.json` changes in the sha and in its counts (51/991 to 74/991 end to end), but a control run at the old pin with the same code gives the same file except for the sha: the counts moved with front-end changes merged since T-TRK-41 last regenerated it (no gate checks that file), not with the pin.

`check.yml` keeps the fetch by sha (`git init ../qadi`, `git fetch --depth 1 origin <sha>`, `git checkout --detach FETCH_HEAD`): it downloads one commit instead of qadi's history, and the step fails unless the checked-out tree equals the pin's `tree`. Verified locally on 2026-12-13 from a fresh directory against origin: HEAD `e0365e0d…`, tree `f4204e90…`, `pnpm-lock.yaml` present.

**Run 49107627531: `success`** (the CI evidence of the move). `check` dispatched (`workflow_dispatch`) on branch `tsl/T-P4-24-qadi-pin-on-main`, head `f984e5b78f5d402364132bfc1ee105a414a65138` (pin `e0365e0d…`), 2026-12-13 12:08:13Z to 13:19:51Z (71 min). From `gh run view 49107627531 --json jobs` and `--log`: step "Check out the pinned qadi sibling" `success` (12:08:33Z to 12:08:46Z; the fetch by sha, the tree guard under `bash -e` and qadi's `pnpm install --frozen-lockfile --ignore-scripts` "Done in 10.4s"); check-step 71 "census freshness: .reports/tsl/census/qadi.json is fresh (69/986 extracted across 73 modules, qadi @ e0365e0d)"; ratchet "15917 tests, 0 unexpected failure(s), 3 known failure(s) still failing, 0 listed test(s) now passing, 0 listed test(s) missing: OK"; STEP-SUMMARY "95 steps, 4231.4 s of step time ... 1 step(s) skipped and 6 test file(s) excluded on CI"; "run-check: all steps passed". The `context canceled` lines in `--log` are the truncation of the live log (cause D above), not a cancellation: the job concluded `success`. The branch's base, `main` 6413e338e (T-P4-22 merged), has its own green push run, 49103677042.

## The runs

Step: the step that failed `pnpm check`. Vitest failures beyond B (20 files, 3 known failures missing) in every vitest run: C1 = census-generality 11abcc5b, C2 = mutation-ledger 4fd0090b, E = mutation-ledger wiring, F1 = scale-sweep 10,000 interfaces, F2 = scale-sweep 20,000 interfaces, F3 = scale-translate 20,000 locals, G = tsl-census-readonly.

| Run | Commit | Started (UTC) | Step | Causes |
|---|---|---|---|---|
| 49066650385 | 3a7c37b2f | 2026-12-13 04:27 | 68 | A |
| 49049596896 | 6f0cd758a | 2026-12-13 01:09 | 68 | A |
| 49017470493 | 34fb415a8 | 2026-12-12 19:39 | vitest | B, C1, C2, D, E, F1 |
| 49006505177 | 31d42faa7 | 2026-12-12 17:53 | vitest | B, C1, C2, D, E, F1, F3 |
| 49006469455 | 7a86e15af | 2026-12-12 17:52 | 68 | A |
| 48997441780 | 4555f96f5 | 2026-12-12 16:25 | vitest | B, C1, C2, D, F1 |
| 48997431666 | f652b3685 | 2026-12-12 16:25 | vitest | B, C1, C2, D, E, F1 |
| 48992467700 | a2937baa2 | 2026-12-12 15:36 | vitest | B, C1, C2, D, F1 |
| 48977784044 | 40372a5c2 | 2026-12-12 13:06 | vitest | B, C1, C2, D, F1, F2 |
| 48970188702 | 9159577f5 | 2026-12-12 11:44 | vitest | B, C1, C2, D, F1, F2 |
| 48969117158 | 1281d1f48 | 2026-12-12 11:32 | vitest | B, C1, C2, D, F1 |
| 48967914186 | 494fbc829 | 2026-12-12 11:19 | vitest | B, C1, C2, D, E, F1, F2 |
| 48944732344 | 4967bffa0 | 2026-12-12 07:01 | 68 | A |
| 48924480387 | 3f78625ed | 2026-12-12 03:20 | 68 | A |
| 48924460716 | d286f59b6 | 2026-12-12 03:19 | 68 | A |
| 48891197036 | 3018c08eb | 2026-12-11 22:40 | vitest | B, C1, C2, D, F1, F2 |
| 48867599231 | c147c561f | 2026-12-11 20:19 | 68 | A |
| 48852747329 | 0372bfbca | 2026-12-11 18:56 | vitest | B, C1, C2, D, F1 |
| 48771065276 | e8f217a62 | 2026-12-11 11:13 | vitest | B, C1, C2, D, F1, F2 |
| 48637573807 | 000069ec4 | 2026-12-10 20:14 | 68 | A |
| 47159752346 | b1fbafeb2 | 2026-12-03 17:12 | vitest | B, C1, C2, D, F1, G |
| 47099909409 | d261bafa8 | 2026-12-03 11:51 | vitest | B, C1, C2, D, F1, F2 |
| 47053285846 | 34d047cc8 | 2026-12-03 06:51 | vitest | B, C1, D, F1, F2 (before step 68 and the 4fd0090b test existed) |
| 47052210440 | fda2c0299 | 2026-12-03 06:43 | vitest | B, C1, D, F1, F2 (likewise) |

The runs where step 68 passed (every excess was load, re-run alone within budget, PROTOCOL §11.10) went on to vitest; the runs where one test stayed over budget alone stopped at step 68, so causes B to F were present there too but not reached.

## Green run

**Run 49095500850: `success`.** `check` dispatched (`workflow_dispatch`) on branch `tsl/T-P4-22-ci-check-green-r2`, head `3a54b139090c5d496b5c9cc1ed8b1b42c961ca6e` (the T-P4-22 branch head, rebased on `main` 9d33c1182 with T-P4-23 merged, pushed under a new name by the orchestrator), 2026-12-13 09:57:31Z to 10:41:25Z (44 min, no `context canceled`). From its log (`gh run view 49095500850 --log`): banner "profile ci (TSL_CHECK_PROFILE=ci) ... skips 68-test-time-budget and excludes 6 Stryker-launching test file(s)"; "68-test-time-budget: skipped on CI (owner decision 2026-12-13)" and one such line per excluded file; ratchet "15915 tests, 0 unexpected failure(s), 3 known failure(s) still failing, 0 listed test(s) now passing, 0 listed test(s) missing: OK"; STEP-SUMMARY "95 steps, 2581.3 s of step time ... 1 step(s) skipped and 6 test file(s) excluded on CI".

Earlier dispatched runs on the branch: 49076696779 (head 8a63b43b3, failed in the qadi checkout, fixed by the sha fetch), 49077103976 (head 52fe868da, ratchet: cause F plus the 14 step-65 test failures fixed above), 49083780498 (head c5da26d25, 73 min, ratchet "15795 tests, 2 unexpected failure(s), 3 known failure(s) still failing": the 2 unexpected are the `packages/front/test/scale-sweep.test.ts` 20,000- and 10,000-interface bounds, cause F, fixed on `main` by T-P4-23 (9d33c1182)).
