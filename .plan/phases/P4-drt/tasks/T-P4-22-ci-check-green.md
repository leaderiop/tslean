---
id: T-P4-22
title: "Make the GitHub `check` workflow green, with no mutation testing on CI (owner decision 2026-12-13)"
phase: P4
lane: drt
status: done
owner: wf62-impl-T-P4-22
claimed_at: 2026-12-13T05:25:56Z
size: M
priority: critical-path
depends_on: [T-P4-23]
human_gate: null
touches:
  - "scripts/run-check.mjs"
  - "scripts/check-steps/65-mutation.mjs"
  - "scripts/check-steps/68-test-time-budget.mjs"
  - "tests/run-check.test.ts"
  - "scripts/test-time-budgets.json"
  - "tests/test-time-budget.test.ts"
  - ".github/workflows/check.yml"
  - ".reports/tsl/ci/README.md"
  - "scripts/lib/check-profile.mjs"
  - "scripts/lib/line-cap.mjs"
  - "scripts/check-steps/README.md"
  - "vitest.config.ts"
  - "tests/mutation-ledger.test.ts"
  - "tests/mutation-gate.test.ts"
  - "tests/mutation-equivalents.test.ts"
kpis: [TSL-S3]
adrs: []
evidence: []
---

# T-P4-22 — Make the GitHub `check` workflow green, with no mutation testing on CI

> **Owner decision, 2026-12-13 (binding, supersedes the host-speed-factor design below where they differ):** "do not run mutation tests on ci". Mutation testing runs only on the owner's machine: the T-P2-101 runner (systemd timer, H-16 option 2) attests into `mutation-ledger`, and local `pnpm check` keeps every mutation step. GitHub Actions runs none of it.

## Goal
`pnpm check` passes on GitHub's `ubuntu-latest` runner for `main`, as it does on the development machine, without dropping, sampling, skipping or weakening any test or gate. Every failure cause found in the runs since CI was enabled is either fixed or recorded with evidence and its own task.

## Why
CI was enabled on 2026-12-03 (H-10 resolution; push and CI delegated by the owner). Every `check` run on `main` since then has concluded `failure` (25 of 25 as of 2026-12-13 06:30 CET, e.g. runs 49066650385, 49049596896, 49006469455). Locally every merge's full gate exits 0 apart from the 3 KNOWN-FAILURE tests, so `main` is only "green" on one machine, and the nightly record (T-P4-19) cannot be green while `check` is red.

Two failure kinds were seen by the orchestrator (a first look, not a complete census):
1. **Step 68 (`68-test-time-budget`, T-P2-104).** On the runner the 1-minute load stays at 3-4, below `loadReference`, so the load factor is 1.00, yet tests run 2-6x their budget: `lower-panic.test.ts` "panic: symbolAt" 116,966 ms against 40,522 allowed; `alias-chains.test.ts` "lens parity" 68,408 ms against 22,812; `scale-sweep.test.ts` 10,000 interfaces 59,250 ms against 20,020; `long-function-body.test.ts` 28,641 ms against 20,020. The budgets were derived on the development machine; the runner's cores are slower per test. The step has no term for host speed, only for load.
2. **Runs ending in `context canceled`** with no failing step named in `--log-failed` (e.g. 49017470493, 48997441780, 48970188702, 48852747329; the last one during `tsl-census --corpus generality: luxon@4262a38: extract exited 2`). Establish what cancels them (job or step timeout, runner resource limit, memory, a concurrency rule, an external network fetch) from the full logs (`gh run view <id> --log`).

## Scope after the owner decision
1. **No mutation testing on CI.** On GitHub Actions (`GITHUB_ACTIONS=true`, or an explicit profile the workflow sets, e.g. `TSL_CHECK_PROFILE=ci`), `pnpm check` runs no step and no test whose work is mutation testing or its cost control:
   - step 68 (`68-test-time-budget`, the per-test budgets of the mutation-run suites, T-P2-104) is skipped on CI and stays in local `pnpm check` unchanged; no host-speed factor is needed;
   - step 65's Stryker modes (`TSL_MUTATION=pr|nightly`) refuse to start on CI with a clear message; its seconds-long consistency check (no Stryker run) may stay;
   - audit every other step and every vitest file for anything that launches Stryker, a mutant run, a dry run or `mutation-enumerate` (e.g. tests that spawn `stryker run`): exclude those on CI too, list them in the report;
   - steps that only read and verify the `mutation-ledger` attestations (66, 67) run no mutation test; keep them unless the audit shows otherwise, and say what they do on a CI checkout without the ledger branch.
   - Each skip prints one line naming the step and "skipped on CI (owner decision 2026-12-13)", and run-check's summary counts skipped steps separately; locally nothing is skipped. A test proves both sides (CI profile skips exactly the listed set; local profile skips nothing).
   - The nightly workflow's `mutation-liveness` job only reads the ledger (it never runs Stryker): leave it.
2. **Every other failure cause** of the failed `check` runs (census below), the `context canceled` runs in particular, is fixed or filed.
3. The host-speed-factor deliverable and its acceptance line below are void (step 68 does not run on CI). Do not change step 68's judgement locally.

## Read first
- `scripts/check-steps/68-test-time-budget.mjs` (header: the budgets cannot be hand-raised; the load factor), `scripts/test-time-budgets.json`, `.reports/tsl/mutation-cost/`
- `.github/workflows/check.yml`
- `gh run list --workflow check.yml -L 30` and the full logs of each failed run
- PROTOCOL §11.10 (re-runs), §14

## Deliverables
- A census in `.reports/tsl/ci/README.md`: every failed `check` run on `main` since 2026-12-03, its failing step(s) or cancel cause, and what fixes it.
- Step 68 judges against the host it runs on, without raising the committed budgets: for example a host-speed factor measured in the same run from a fixed, committed calibration workload, relative to the reference recorded with the budgets, applied like the load factor (scaling up only, never below 1). The factor and its measurement are printed on every excess line. A real regression (a test that got slower relative to the calibration workload) must still fail on both hosts: show it with a planted slowdown.
- Whatever the census shows the `context canceled` runs need (a workflow change, a timeout, a cached external input, or a filed task when it is outside these touches).
- Tests for the new factor in `tests/test-time-budget.test.ts`.

## Instructions
1. Census first: read the full log of each failed run and classify it. Do not assume the two kinds above are the only ones.
2. Design the host-speed factor so that it cannot hide a regression on the development machine (factor 1 there within noise) and cannot be gamed by a slow calibration (the calibration workload is committed, deterministic, and of the same kind of work as the budgeted tests: TypeScript checker extraction).
3. Prove green on GitHub: push the branch (the orchestrator pushes when asked in the handoff; agents never push) or run the workflow on a pull request, and record the run ids. If you cannot get a remote run, say so and the orchestrator will push it.
4. Never drop, skip or sample a test or a gate, never edit `scripts/test-time-budgets.json` budgets by hand (the step re-derives them), never mark a test as a known failure to get green.

## Acceptance criteria
- [x] `.reports/tsl/ci/README.md` classifies every failed `check` run on `main` since 2026-12-03
- [x] On the CI profile `pnpm check` runs no mutation step or Stryker-launching test (the listed set is skipped with its line); on the local profile nothing is skipped — `npx vitest run tests/run-check.test.ts` → passes
- [ ] ~~Step 68 host factor~~ void by the owner decision of 2026-12-13
- [x] A `check` workflow run on the merged commit (or on the branch head, rebased on `main`) concludes `success` — run id recorded: **49095500850** (head 3a54b1390, success, 2026-12-13T09:57:31Z to 10:41:25Z)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1) — reviewer wf68-rev-T-P4-22, solo (§7 exception (a)), exit 0 on the tree rebased onto be8948961, baseline-only: yes

## Pitfalls
- A factor computed from the whole suite's duration would hide a single slow test: compute it from the calibration workload only.
- The runner has 4 vCPUs and the step uses 4 workers; contention among workers is part of what the factor measures, so measure the calibration at the same worker count.

## Out of scope
- Changing the budgets' derivation from the mutation-cost profile (T-P2-104). The nightly workflow (T-P4-16/19), except where the census shows a shared cause.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 orchestrator: scope amended by owner decision, claim kept

- The owner said "do not run mutation tests on ci". Scope section added; the host-speed factor is void. The claim (owner wf62-impl-T-P4-22, worktree /home/yopu/Project/Perso/tsl-T-P4-22, branch at the claim commit, no work yet) is kept and resumed under the amended scope. touches gained scripts/run-check.mjs, scripts/check-steps/65-mutation.mjs and tests/run-check.test.ts.

### 2026-12-13T07:45Z · wf62-impl-T-P4-22 (continued by wf63-impl-T-P4-22) · claimed → blocked
- Rebased onto main 7108b7118 first (the owner decision "do not run mutation tests on ci"); worked under the amended scope. Owner and claimed_at kept.
- Census: all 24 failed `check` runs on `main` since 2026-12-03 classified from their full job logs (`gh api .../actions/jobs/<id>/logs`), in `.reports/tsl/ci/README.md`. Causes: A step 68 (8 runs); B no `../qadi` sibling, 20 differential files fail at load (16, every run that reached vitest); C depth-1 clone, 11abcc5b and 4fd0090b unreadable (16, 14); D **`context canceled` is not a cancel**: a 2,000,000-character line written twice by `packages/drt/test/tsrunner.test.ts` "2 MB written to stdout" stalls GitHub's log pipeline 1.5-4 h (jobs of 2 h 45 min to 5 h 28 min; each ends with the ratchet's exit 1); E an `isolate: false` order dependence in `tests/mutation-ledger.test.ts` wiring (4); F the scale tests' absolute wall-clock bounds on the slower runner (16, 8, 1); G one tsl-census-readonly failure (1, not reproduced).
- Did:
  - `scripts/lib/check-profile.mjs` (new): the `ci`/`local` profile (`TSL_CHECK_PROFILE`, else `GITHUB_ACTIONS=true`; any other value refused), `CI_SKIPPED_STEPS` = step 68, `CI_EXCLUDED_TESTS` = the six Stryker/ledger/enumeration/DRT-mutant-launching test files (audit in the module header and the report).
  - `scripts/run-check.mjs`: profile banner; `runCheckStep` skips the listed steps under `ci` with the line "<step>: skipped on CI (owner decision 2026-12-13)" (full run and `--step`); the vitest phase names each excluded file the same way; STEP-SUMMARY counts skipped steps and excluded files apart. Local: nothing skipped. vitest output echoed through `scripts/lib/line-cap.mjs` (new; 10,000 characters per line plus a marker; the JSON report and the unhandled-error scan read the whole output) — fixes D.
  - `scripts/check-steps/65-mutation.mjs`: `TSL_MUTATION=pr|nightly` refuses with exit 2 on `ci`, before any Stryker run; the unset mode's consistency check unchanged. Steps 66/67 kept (read-only; no local ledger branch on CI → "no attestation", pass).
  - `vitest.config.ts`: every project also excludes `CI_EXCLUDED_TESTS` under `ci` (PROJECT_DEFINITIONS unchanged); `tests/run-check.test.ts` added to SPAWNING_TESTS.
  - `.github/workflows/check.yml`: `TSL_CHECK_PROFILE: ci`; `fetch-depth: 0` (C); a local `main` from `origin/main` when absent; `../qadi` cloned at `scripts/qadi-pin.json` and installed `--frozen-lockfile --ignore-scripts` (B); `workflow_dispatch` so a branch can be checked before main.
  - `tests/mutation-ledger.test.ts`: `vi.resetModules()` before importing `stryker.config.mjs` (E; reproduced locally with `TSL_VITEST_SERIAL=1 npx vitest run tests/mutation-gate.test.ts tests/mutation-ledger.test.ts -t "wiring|stryker.config.mjs" --sequence.shuffle.files --sequence.seed=1`: 1 failed before, 4 passed after).
  - `scripts/check-steps/README.md`: the `TSL_CHECK_PROFILE` knob and the echo cap.
  - Filed **T-P4-23** on main (96e3b68c2, under the lock): F, the scale-sweep / scale-translate bounds, plus G as a watch item. Outside these touches and needs a design that still fails a regression on both hosts.
- Scope amendment (§6.3): touches gained `scripts/lib/check-profile.mjs`, `scripts/lib/line-cap.mjs` (the shared profile and the cap, importable by run-check, step 65 and the vitest config without running run-check's main), `vitest.config.ts` (the only place a per-project exclusion can be set: `vitest --exclude` does not reach inline projects, checked with `vitest list`), `tests/mutation-ledger.test.ts` (E), `scripts/check-steps/README.md` (knob doc). None is in the touches of a claimed/in-progress/review/blocked task (checked against all active task files). `scripts/check-steps/68-test-time-budget.mjs`, `scripts/test-time-budgets.json` and `tests/test-time-budget.test.ts` stay untouched (the host factor is void).
- Acceptance:
  - [x] census — `.reports/tsl/ci/README.md`, 24 runs classified
  - [x] CI profile skips exactly the listed set, local nothing — `npx vitest run tests/run-check.test.ts` → exit 0, 19 passed (profile, the listed set and its source-scan audit, `--step` both sides, `vitest list` both sides, step 65 both sides, the line cap incl. the real 2 MB row)
  - [ ] a `check` run on GitHub concludes success — **not yet: blocked** (below)
  - [ ] `pnpm check` exits 0 — reviewer's (§9 step 5); see the implementer full run below
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → 0; `npx vitest run tests/run-check.test.ts tests/run-check-known-failures.test.ts tests/mutation-ledger.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts tests/vitest-projects.test.ts tests/stryker-lean-skip.test.ts tests/test-time-budget.test.ts tests/check-plan.test.ts tests/check-dod-table.test.ts tests/nightly-workflow.test.ts` → 468 passed after rewording two comments of check-profile.mjs that tripped vitest-projects rule (d) (first run: 1 failed, rule (d)). No package under `packages/` changed: no package suite. Check-steps: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 10-plan-lint` → 0; the same with `TSL_CHECK_PROFILE=ci` and `65-mutation 68-test-time-budget` → 0, 68 skipped with its line and counted in the summary.
- Implementer full check (§7 exception (a), scripts/** touched), once, on the branch rebased onto 96e3b68c2: `pnpm check` → exit 0 (load 10-12), profile local (nothing skipped, step 68 ran: 463 s), ratchet "16014 tests, 0 unexpected, 3 known failure(s) still failing": baseline-only: yes. The two 2 MB lines were echoed capped (max line 10,062 characters, 2 markers).
- Mutations (each applied alone, `npx vitest run tests/run-check.test.ts`, all killed):
  - GITHUB_ACTIONS detection removed → "is local by default and ci exactly when GITHUB_ACTIONS is true", "ci by GITHUB_ACTIONS=true alone", step 65 CI refusal
  - invalid TSL_CHECK_PROFILE accepted → "refuses any other value", "an unknown TSL_CHECK_PROFILE stops the run with exit 2", "… with a Stryker mode is exit 2"
  - GITHUB_ACTIONS wins over an explicit profile → "an explicit TSL_CHECK_PROFILE wins", "local (… TSL_CHECK_PROFILE=local over GITHUB_ACTIONS=true)"
  - runCheckStep skip removed → "ci (TSL_CHECK_PROFILE=ci): 68 prints its skip line …", "ci by GITHUB_ACTIONS=true alone"
  - skipsStep ignores the profile → "CI skips exactly step 68 …; local skips nothing", "local (default …)"
  - vitest config exclusion removed → "the ci file set is the local one minus the listed files"
  - excludedTests ignores the profile → the listed-set test, the `vitest list` test
  - step 65 refusal removed → "TSL_MUTATION=pr or nightly under the ci profile: exit 2"; refusal on every profile → "locally the pr mode is not refused"; unknown profile swallowed in 65 → "an unknown TSL_CHECK_PROFILE with a Stryker mode is exit 2"
  - line cap removed → the three line-cap unit tests; echo bypasses the cap → "on the real run: the 2 MB stdout row … echoed capped"; end() marker flush removed → "a last line with no newline is cut too"
  - summary skipped count removed, skip line not printed → the ci `--step` test; invalid profile not stopping run-check → "an unknown TSL_CHECK_PROFILE stops the run"
  - an excluded file dropped from the list → the listed-set test and the source-scan audit
  - mutation-ledger `vi.resetModules()` removed → the order reproduction above fails
  - check.yml (fetch-depth, local main, qadi, profile env, dispatch): no local test can run the workflow; the GitHub run is its test.
- Not verified locally: `pnpm install --frozen-lockfile --ignore-scripts` of qadi at the pin from the registry (an offline simulation was abandoned: /tmp is at 100 % inodes, 4.6k free of 1M; orchestrator, please note), and whether check-step 71 (now active on CI) passes on the runner.
- Blocked: (1) **T-P4-23** (the scale tests' bounds, cause F) must land before a green run is possible; (2) **orchestrator: push branch for a CI run**: push `tsl/T-P4-22-ci-check-green` and run `gh workflow run check.yml --ref tsl/T-P4-22-ci-check-green` (the `workflow_dispatch` this branch adds; a pushed branch alone triggers nothing). A run before T-P4-23 lands is still worth it: it should fail only on F (scale-sweep / scale-translate) and proves A-E fixed; record its id here. Unblock: T-P4-23 done, branch rebased, a dispatched run concludes success → status review.


### 2026-12-13T09:30Z · wf62-impl-T-P4-22 (continued by wf65-impl-T-P4-22) · blocked → blocked
- New evidence (orchestrator): dispatched check run **49076696779** on this branch (head 8a63b43b3) failed after 25 s in "Check out the pinned qadi sibling": `fatal: unable to read tree (a3ac039aae19539c82038714fbed16685dc96f84)`. Cause: the pin is on no branch of leaderiop/qadi (branch arch-wave-5 deleted; not in main), reachable only through `refs/pull/153/head` (`git ls-remote https://github.com/leaderiop/qadi.git | grep a3ac039a` → that ref alone); a plain `git clone` fetches no pull ref.
- Did:
  - `.github/workflows/check.yml`: the step now runs `git init ../qadi`, `git remote add origin …`, `git fetch --depth 1 origin <sha>`, `git checkout --detach FETCH_HEAD`, and fails unless `HEAD^{tree}` equals the pin's `tree`; then the same `pnpm install --frozen-lockfile --ignore-scripts`. Comment cites the run.
  - `.reports/tsl/ci/README.md`: cause B's fix reworded; new section "The qadi pin depends on `refs/pull/153/head`" (the dependency, the run, the local verification, and that PR 153's squash merge `e0365e0d…` is on qadi's main with the same tree `f4204e90…`: `gh api repos/leaderiop/qadi/compare/e0365e0d…...main` → ahead, behind 0; `git fetch --depth 2 origin e0365e0d…; git log --format='%H %T'`).
  - Filed **T-P4-24** on main (ff9056d15, under the lock, `check-plan --check-trackers` → 0): move the pin to e0365e0d (same tree; census diff expected to be the recorded sha only). depends_on T-P4-22 (shares check.yml and the CI README). Not done here.
- Verification (local, against origin, fresh directories under the worktree's gitignored .tmp/; /tmp is at 100 % inodes):
  - the step's `run` block extracted from the parsed check.yml (pnpm install replaced by an echo) run in a scratch repo containing only `scripts/qadi-pin.json` → exit 0; `../qadi` HEAD `a3ac039aae19539c82038714fbed16685dc96f84`, tree `f4204e90c62c3c41e26e40f80660d3c27b68396b`, `pnpm-lock.yaml` present.
  - mutation: pin `tree` replaced by zeros → the same block exits 1 (the tree guard fires).
  - not verified locally: qadi's `pnpm install --frozen-lockfile --ignore-scripts` from the registry (unchanged from the previous entry).
- Cheap gates: `node scripts/check-plan.mjs` → 0 (687 tasks valid; the branch predates T-P4-24); `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; check.yml parses as YAML (`python3 -c 'yaml.safe_load(…)'`). No package, script, vitest config or generator input changed in this fix: no package suite, no check-step, no full check (§7 exceptions not triggered). `pnpm check` exits 0: deferred to §9 step 5.
- Diff inside touches: only `.github/workflows/check.yml`, `.reports/tsl/ci/README.md` and this task file.
- Still blocked: (1) **T-P4-23** (wave 64, claimed); (2) **orchestrator: push branch for a CI run**: push `tsl/T-P4-22-ci-check-green` and `gh workflow run check.yml --ref tsl/T-P4-22-ci-check-green`; expected to pass the qadi step now and fail only on cause F until T-P4-23 lands. Unblock: T-P4-23 done, branch rebased, a dispatched run concludes success → status review.

### 2026-12-13T08:55Z · wf62-impl-T-P4-22 (continued by wf66-impl-T-P4-22) · blocked → blocked
- New evidence (orchestrator): dispatched check run **49077103976** on 52fe868da ran 71 min (was 3-5 h): the qadi sha fetch, the full history and the log-line cap worked, no `context canceled`. The ratchet failed: 16 unexpected failures.
- Cause, from the full log (`gh run view 49077103976 --log`): 2 are `packages/front/test/scale-sweep.test.ts` (cause F, T-P4-23). The other 14 are this task's: 4 in `tests/mutation-equivalents.test.ts` ("the register in the scores (T-P2-109)") and 10 in `tests/mutation-gate.test.ts` ("check-step 65 prints both scores and breaks on the strict one (T-P2-70, T-P2-95)", incl. its two `TSL_MUTATION_PLAN` cases). All fail on an empty `console.log` capture (`expected [] to include 'mutation gate: translate score: …'`): they call step 65's `run()` in process with `TSL_MUTATION=nightly|pr`, and on the runner (`GITHUB_ACTIONS=true`, `TSL_CHECK_PROFILE=ci`) the step now refuses those modes with exit 2 before scoring.
- Choice: **pin the local profile in the two helpers, no exclusion.** Both helpers (`nightly` in mutation-gate, `step` in mutation-equivalents) inject `runStryker`, a fake that writes a saved report: they test the scoring, the strict score, the register and the plan denominator over saved reports and launch no Stryker. Both files also hold many consistency-check and register tests that must run on CI, so neither qualifies for whole-file exclusion. Each helper now stubs `TSL_CHECK_PROFILE=local` where it sets `TSL_MUTATION` (the files' `afterEach(vi.unstubAllEnvs)` restores it). `CI_EXCLUDED_TESTS` is unchanged.
- Did:
  - `tests/mutation-gate.test.ts`, `tests/mutation-equivalents.test.ts`: the stub, with a comment (3 lines each).
  - `tests/run-check.test.ts`: new test "a kept test file that drives step 65's scored modes over a fake run pins the local profile, so it runs on CI too": every non-excluded test file that stubs a non-empty `TSL_MUTATION` and injects `runStryker` must be exactly these two and must stub `TSL_CHECK_PROFILE=local`.
  - `scripts/lib/check-profile.mjs`: header comment only (the two files pin the local profile, and why).
  - `.reports/tsl/ci/README.md`: the run, the 14 failures, the cause, the choice and the local reproduction; the "Green run" section lists both dispatched runs so far.
- Scope amendment (§6.3): touches gained `tests/mutation-gate.test.ts` and `tests/mutation-equivalents.test.ts` (the finding's fix lives there). Neither is in the touches of any claimed/in-progress/review/blocked task (checked against all active task files on main: T-P2-121, T-P2-144, T-P2-64, T-P4-19, T-P4-23, T-P6-20).
- Verification:
  - before the fix (stub removed): `TSL_CHECK_PROFILE=ci npx vitest run tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts` → 14 failed, 100 passed (the same 4 + 10 as the CI run)
  - after: the same → 114 passed; with `GITHUB_ACTIONS=true` instead → 114 passed
  - `TSL_CHECK_PROFILE=ci npx vitest run tests/run-check.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts tests/vitest-projects.test.ts` → 141 passed
- Mutations: stub removed from mutation-gate.test.ts → the new run-check test fails (`npx vitest run tests/run-check.test.ts -t "pins the local profile"`: 1 failed) and, under `TSL_CHECK_PROFILE=ci`, the 10 mutation-gate tests fail; stub removed from both → 14 fail under ci (above).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 0 (687 tasks valid); `npx vitest run tests/run-check.test.ts tests/run-check-known-failures.test.ts tests/mutation-ledger.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts tests/vitest-projects.test.ts tests/stryker-lean-skip.test.ts tests/test-time-budget.test.ts tests/check-plan.test.ts tests/check-dod-table.test.ts tests/nightly-workflow.test.ts` → 11 files, 469 passed. No package under `packages/` changed: no package suite. Check-steps: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 10-plan-lint` → 0; `TSL_CHECK_PROFILE=ci TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 68-test-time-budget` → 0, 68 skipped with its line.
- Full check: not re-run. The only `scripts/**` change in this fix is a comment in check-profile.mjs; §7 exception (a)'s one implementer run was done (previous entry, baseline-only: yes), and a second run is only for a failure that run found; a local full check runs the local profile and cannot exercise this failure. `pnpm check` exits 0: deferred to §9 step 5.
- Still blocked: (1) **T-P4-23** (cause F, wave 64); (2) **orchestrator: push branch for a CI run**: push `tsl/T-P4-22-ci-check-green` and `gh workflow run check.yml --ref tsl/T-P4-22-ci-check-green`; expected to fail only on the 2 scale-sweep tests (cause F) until T-P4-23 lands. Unblock: T-P4-23 done, branch rebased, a dispatched run concludes success → status review.

### 2026-12-13T09:56Z · wf62-impl-T-P4-22 (continued by wf67-impl-T-P4-22) · blocked → blocked
- New evidence (orchestrator, checked with `gh run view 49083780498 --json …` and `--log`): dispatched check run **49083780498** on c5da26d25 (73 min) failed only on the 2 `packages/front/test/scale-sweep.test.ts` bounds (20,000 and 10,000 interfaces, cause F); ratchet "15795 tests, 2 unexpected failure(s), 3 known failure(s) still failing". Every other census cause (A-E, the step-65 test fix) passed on the runner. Blocker **T-P4-23 is done** on main 9d33c1182 (train wf64-train-1).
- Did:
  - Rebased onto main 9d33c1182: clean, no conflict (vitest.config.ts also changed on main; merged automatically).
  - `.reports/tsl/ci/README.md` "Green run": run 49083780498 recorded (head, duration, ratchet line, cause F fixed by T-P4-23).
  - No code change. Owner and claimed_at kept (continuation, not a new claim).
- Checks on the rebased tree:
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 0 (688 tasks valid)
  - `npx vitest run tests/run-check.test.ts tests/run-check-known-failures.test.ts tests/mutation-ledger.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts tests/vitest-projects.test.ts tests/stryker-lean-skip.test.ts tests/test-time-budget.test.ts tests/check-plan.test.ts tests/check-dod-table.test.ts tests/nightly-workflow.test.ts` → 11 files, 469 passed
  - `TSL_CHECK_PROFILE=ci npx vitest run tests/run-check.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts tests/vitest-projects.test.ts` → 4 files, 141 passed
  - run-check skip logic, ci: `TSL_CHECK_PROFILE=ci TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 68-test-time-budget` → exit 0; banner "profile ci … skips 68-test-time-budget and excludes 6 Stryker-launching test file(s)", line "68-test-time-budget: skipped on CI (owner decision 2026-12-13)", STEP-SUMMARY "1 step(s) skipped and 0 test file(s) excluded on CI" (no vitest phase in `--step`)
  - local: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 10-plan-lint` → exit 0; "profile local: nothing is skipped"
  - `git diff --name-only main...HEAD` → only touches files plus this task file; no tracker on the branch.
- Full check: not run (no code change since the §7 exception (a) run; `pnpm check` exits 0 deferred to §9 step 5).
- Still blocked: **orchestrator: push branch for a CI run (expected green: all census causes fixed, T-P4-23 merged)**: push `tsl/T-P4-22-ci-check-green` and `gh workflow run check.yml --ref tsl/T-P4-22-ci-check-green`. Unblock: that run concludes success → record its id in the README and here, status review.

### 2026-12-13T11:00Z · wf62-impl-T-P4-22 (continued by wf68-impl-T-P4-22) · blocked → in-progress → review
- New evidence (orchestrator): head 3a54b1390 pushed as `tsl/T-P4-22-ci-check-green-r2` (new name, no force-push) and dispatched: check run **49095500850** concluded **success**, 2026-12-13T09:57:31Z to 10:41:25Z (44 min). Verified here with `gh run view 49095500850 --json conclusion,headSha,...` → `success`, headSha `3a54b139090c5d496b5c9cc1ed8b1b42c961ca6e`, event `workflow_dispatch`; and `--log`: profile ci banner, step 68 and the 6 excluded files each with "skipped on CI (owner decision 2026-12-13)", ratchet "15915 tests, 0 unexpected failure(s), 3 known failure(s) still failing, 0 listed test(s) now passing, 0 listed test(s) missing: OK", STEP-SUMMARY "95 steps ... 1 step(s) skipped and 6 test file(s) excluded on CI". Unblocked; status in-progress, then review.
- Did: `.reports/tsl/ci/README.md` "Green run" records run 49095500850; this task file (acceptance ticks, status, entry). No code change after 3a54b1390, so the green run covers all the code. Not rebased (main moved to be8948961; the reviewer rebases at §9 step 5). Owner and claimed_at kept (continuation).
- Acceptance:
  - [x] census — `.reports/tsl/ci/README.md`, 24 runs classified (unchanged)
  - [x] CI profile skips exactly the listed set, local nothing — `npx vitest run tests/run-check.test.ts` (within the 11-file run below) → passed; on the runner: run 49095500850 log above
  - [x] a `check` run concludes success — run 49095500850, head 3a54b1390
  - [ ] `pnpm check` exits 0 — deferred to §9 step 5 (reviewer / merge train)
- Pre-review gate and cheap gates on 3a54b1390 (+ this doc-only commit), load 9.3:
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 0 (688 tasks valid)
  - `npx vitest run tests/run-check.test.ts tests/run-check-known-failures.test.ts tests/mutation-ledger.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts tests/vitest-projects.test.ts tests/stryker-lean-skip.test.ts tests/test-time-budget.test.ts tests/check-plan.test.ts tests/check-dod-table.test.ts tests/nightly-workflow.test.ts` → 11 files, 469 passed
  - `TSL_CHECK_PROFILE=ci npx vitest run tests/run-check.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts tests/vitest-projects.test.ts` → 4 files, 141 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 10-plan-lint` → "all steps passed" (profile local); `TSL_CHECK_PROFILE=ci TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 68-test-time-budget` → exit 0, 68 skipped with its line, STEP-SUMMARY "1 step(s) skipped"
  - No package under `packages/` changed: no package suite. No generator input changed.
- Mutations: unchanged since the earlier entries (no code change); the list there stands.
- Full check: not re-run by the implementer (the §7 exception (a) run was done, baseline-only: yes; no code change since). `pnpm check` exits 0: deferred to §9 step 5.
- Diff inside touches: `git diff --name-only main...HEAD` → touches files plus this task file; no tracker on the branch.

### 2026-12-13T12:40Z · wf68-rev-T-P4-22 (reviewer) · review → done
- Verdict: **approved, train: solo** (§9 step 5 solo exception: the diff touches `scripts/**` and `vitest.config.ts` beyond SPAWNING_TESTS, §7 exceptions (a)/(b); also critical-path).
- Step 1 (diff): `git diff --stat main...HEAD` → 13 files, all in touches plus this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Diff matches the amended scope (owner decision 2026-12-13): step 68 skipped on CI only, step 65 Stryker modes refused on CI only, 6 Stryker/ledger/enumeration/DRT-mutant test files excluded on CI only, nothing skipped locally. Host-speed factor void, step 68 / budgets / test-time-budget.test.ts untouched. Independent audit: `grep -rlE "stryker|drt-mutation|mutation-enumerate|coldRun|seededRerun|mutation-runner" tests packages/*/test scripts/check-steps` → every non-excluded hit is a comment, a fake run, a read-only import or vitest/Lean only (no Stryker launch); no other check-step runs Stryker or drt-mutation. Deviations: none claimed; the unrebased branch was accepted (rebased here).
- Step 2 (acceptance, re-run):
  - census: `gh run list --workflow check.yml --branch main -L 60` filtered 2026-12-03 to 2026-12-13T05:00 → 24 runs, all `failure`, every id present in `.reports/tsl/ci/README.md`.
  - CI profile: `npx vitest run tests/run-check.test.ts …` (the implementer's 11-file set) → 11 files, 469 passed; `TSL_CHECK_PROFILE=ci npx vitest run tests/run-check.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts tests/vitest-projects.test.ts` → 141 passed; `vitest list --filesOnly` local 487 files vs `GITHUB_ACTIONS=true` 481 → difference exactly the 6 listed files; `TSL_CHECK_PROFILE=ci TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 68-test-time-budget` → exit 0, 68 skip line, summary "1 step(s) skipped"; `TSL_CHECK_PROFILE=ci TSL_MUTATION=pr` step 65 → refusal message; `TSL_CHECK_PROFILE=bogus … --step 10-plan-lint` → exit 2.
  - green run: `gh run view 49095500850 --json …` → success, headSha 3a54b139090c, workflow_dispatch, 09:57:31Z-10:41:25Z; `--log` → ci banner, 68 + 6 files "skipped on CI (owner decision 2026-12-13)", ratchet "15915 tests, 0 unexpected failure(s), 3 known failure(s) still failing … OK", STEP-SUMMARY "95 steps … 1 step(s) skipped and 6 test file(s) excluded on CI". `git diff --stat 3a54b1390 ffd298540` → only the README and this task file.
- Step 3 (reviewer mutations, each alone, `npx vitest run tests/run-check.test.ts`): GITHUB_ACTIONS compared to "1" → 3 failed; skipsStep always false → 3 failed; line-cap room ignores accumulated length → 2 failed; line-cap length not reset per line → 3 failed; step 65 CI refusal disabled → 1 failed; mutation-timeouts dropped from CI_EXCLUDED_TESTS → 2 failed; vitest.config profile exclusion removed → 1 failed; StringDecoder replaced by chunk.toString → 1 failed; summary skip lines removed → 1 failed; step 65 refusal only for nightly → 1 failed. **Survivors (2, non-blocking, echo-only):** (a) the per-file line run-check prints before the vitest phase removed (the summary still names each excluded file; the pre-phase line is seen in the CI log above); (b) capMarker emitted only when dropped > 1 (a line of exactly max+1 characters loses one character without a marker; cosmetic, the JSON report and error scan read the whole output).
- Step 4 (cheap gates, pre-rebase): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 0 (688 tasks valid, stale-tracker warning only, by design on a branch).
- Step 5: rebased onto main be8948961 (8 commits: T-P2-144 front memo, T-P4-23 record; no overlap with touches; clean). R4: no regenerated artifact in touches. Full gate once (local profile), detached, load 9.6 at start (peak 34 during vitest from other agents): `pnpm check` → **exit 0**, "profile local: nothing is skipped", step 68 ran, ratchet "16137 tests, 0 unexpected failure(s), 3 known failure(s) still failing … OK", STEP-SUMMARY 96 steps, max echoed line 10,062 characters (the 2 MB rows capped). **baseline-only: yes.**
- Note: the green GitHub run is on 3a54b1390 (before the T-P2-144 rebase); the next `check` run on main after this merge is the confirmation on the merged tree.
