---
id: T-P4-08
title: "Nightly CI: DRT nightly profile, canaries, 7-day record"
phase: P4
lane: drt
status: done
owner: wf47-impl-T-P4-08
claimed_at: 2026-12-11T22:41:51Z
size: M
priority: normal
depends_on: [T-P4-05, T-P0-17, T-P1-11, T-M0-14, T-P2-101]
human_gate: H-10
touches:
  - ".github/workflows/nightly.yml"
  - ".reports/tsl/nightly/README.md"
  - "tests/nightly-workflow.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-08 — Nightly CI: DRT nightly profile, canaries, 7-day record

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal · Human gate: **H-10** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** [T-P4-05](T-P4-05-drt-gate.md), [T-P0-17](../../P0-front-end/tasks/T-P0-17-ts-canary.md), [T-P1-11](../../P1-lean-core/tasks/T-P1-11-lean-canary.md), [T-M0-14](../../M0-stabilize/tasks/T-M0-14-ci-alignment.md)
> **Unblocks:** [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

A scheduled workflow runs the DRT nightly profile (≥ 10⁶ cases) and the TypeScript and Lean canaries, publishing results as artifacts, and checks that the mutation runner is alive (re-scoped 2026-12-02, see below). After the human enables it (H-10), 7 consecutive green nights are recorded.

## Why

**Mutation gate (re-scoped 2026-12-02 by the owner-delegated agent panel, wf_50afc3f3-c64, record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md)):** the T-P2-101 continuous runner supersedes this workflow as the authority on mutation scores. The nightly `TSL_MUTATION=nightly` mode becomes a **runner liveness check only**: it reads the `mutation-ledger` branch and fails when the newest attestation of tsir, front or translate is older than the staleness bound set by T-P2-108, or the runner has posted no heartbeat. It does not run Stryker and its result is never cited as a score. Dedicated runner hardware is owner gate H-16, not H-10.


The cutover checklist needs 7 nightly DRT runs (ARCHITECTURE §5), and R-1/R-2 need canaries. Nothing ran them (review I5, missing T-P4-08).

## Read first

- `.github/workflows/check.yml`
- [DECISIONS-NEEDED H-10](../../../DECISIONS-NEEDED.md)

## Deliverables

- the workflow file
- a record page listing each night's run

## Instructions

1. The agent writes and validates the YAML. Only the human can push and enable it (H-10).
2. The mutation job is a liveness check of the T-P2-101 runner over the `mutation-ledger` branch (fetch the branch; compare the newest attestation dates with the T-P2-108 bound). It never runs Stryker.

## Acceptance criteria

- [x] the YAML parses
- [x] the mutation job is a runner liveness check only (cite the job lines; it fails on a fixture ledger whose newest attestation is past the bound)
- [x] ~~after H-10: 7 consecutive green runs recorded~~ moved to [T-P4-16](T-P4-16-nightly-record.md) (filed 2026-12-12 in plan commit b40824d7 from review finding F3; T-P7-01 now depends on T-P4-16). Here: the record job's green rule is tested (green only when all four jobs succeed)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (full gate: train wf47-train-2)

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-02 · orchestrator · re-scoped (agent panel)
- Decision: owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15. Superseded as the mutation authority by the T-P2-101 continuous runner; the nightly `TSL_MUTATION` mode becomes a runner liveness check only. The hardware question is H-16 (Open). Goal, Why, Instructions and Acceptance edited; depends_on += T-P2-101.

### 2026-12-12T00:30Z · wf47-impl-T-P4-08 · in-progress → review
- Did: `.github/workflows/nightly.yml` (schedule `17 2 * * *` + `workflow_dispatch`, `permissions: contents: read`, `concurrency: nightly`). It has five jobs. `drt` runs `pnpm ts-lean drt --profile nightly --seed <UTC YYYYMMDD> --jobs 4`, uploads the report as the `drt-nightly` artifact and writes a summary output. `ts-canary` and `lean-canary` run `sh scripts/{ts,lean}-canary.sh` under `set -o pipefail`, upload the log, and fail on a `: skipped (` line (offline / no elan: in CI that means nothing was measured; lean-canary's measured `install skipped (already installed)` does not match). `mutation-liveness` is described below. `record` (`needs` all four, `if: always()`) prints the night's row for the record page. `.reports/tsl/nightly/README.md` is the record page: per-job table, green rule (all four jobs succeed), preconditions, how to record a row, and an empty record (0 / 7). `tests/nightly-workflow.test.ts` has 14 tests: shape; the liveness step and each canary step extracted from the YAML and run as bash, against fixture ledgers and against a stub canary.
- Mutation job = runner liveness only (D-15, re-scope 2026-12-02), `.github/workflows/nightly.yml:130-198`: `git fetch --no-tags origin +refs/heads/mutation-ledger:refs/heads/mutation-ledger` (l. 146), then step `id: liveness` (l. 150). It imports only `LEDGER_BRANCH, LEDGER_REF, latestAttestations, ledgerHead` (scripts/mutation-ledger.mjs), `STALE_DAYS, ageInDays` (scripts/mutation-runner.mjs) and `PACKAGES` (stryker.config.gate.mjs). For each of tsir, front and translate it reads the newest attestation's manifest `date` (`git show`). It fails on: no ledger branch; a package with no attestation; an unreadable date; or `age > STALE_DAYS`. It never runs Stryker. The test asserts this: no Stryker CLI or API, `coldRun`, `attest`, enumeration, `TSL_MUTATION`, step 65 or run-check in the job; the import set is exact; the only process is `git show`.
- Acceptance:
  - the YAML parses: `npx vitest run tests/nightly-workflow.test.ts` → 14 passed (js-yaml load + shape); `node -e` js-yaml load → jobs drt, ts-canary, lean-canary, mutation-liveness, record.
  - liveness only, failing on a stale fixture ledger: the same file, tests "fails on a ledger whose newest attestation of one package is past the bound" (translate 37 days → exit 1, `translate: STALE: … (> 7)`), "bound inclusive" (7 d pass, 8 d fail), "newest wins", "missing package", "no ledger branch" and "bad date" all exit 1, and fresh → exit 0. Against the real local ledger: `tsir: ok … 2026-12-11 is 0 days old`, `front: MISSING`, `translate: MISSING`, exit 1.
  - after H-10, 7 consecutive green runs recorded: **open**. This can only happen after the merge, the push and the enabling (H-10 resolved 2026-12-03: the orchestrator pushes and enables), plus 7 nights. See Deviations.
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff touches no `scripts/**`, `package.json`, lockfile, lakefile or schema, and `vitest.config.ts` only gains a `SPAWNING_TESTS` entry).
- Workflow commands exercised locally: `pnpm ts-lean drt --profile nightly --seed 20261211 --jobs 4` → exit 0, PASS, 107 functions, 1 000 067 cases, 0 divergences / 0 flaky / 0 harness, 1353.7 s wall at load about 3 to 8. One shard dominated the run; T-P4-05 recorded 55.9 s for 88 functions. The job timeout is 180 min. The `drt` Summary step, run on that report → `summary=pass: 1000067 cases, 0 divergences, 0 flaky, 0 harness, seed 20261211`. The `record` step with liveness success/failure → `**green**` / `**red**` rows. The canary scripts were not run here (they need network to resolve the candidate). Their steps are tested with a stub canary.
- Cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → 650 tasks valid (1 warning: stale tracker, by design on a branch). Generators: none of the diff's outputs is a regenerated artifact. `npx vitest run tests/vitest-projects.test.ts tests/nightly-workflow.test.ts` → 21 passed (SPAWNING_TESTS membership-only change).
- Pre-review gate: no `packages/<pkg>` in the diff, so there is no package suite to run. No check-step input of 71-76 changes. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → all steps passed (task file).
- Implementer mutations (each applied to nightly.yml, the test file run, the file restored). Every one is killed:
  - stale `>` → `>=`: killed by "bound inclusive"
  - drop `failed = true` (stale): killed by "past the bound"
  - drop the missing-package branch: killed by "no attestation"
  - drop `failed = true` (no ledger): killed by "ledger branch does not exist"
  - drop the date check: killed by "not YYYY-MM-DD"
  - `process.exit(0)`: killed by "past the bound"
  - iterate tsir only: killed by "newest wins" and "no attestation"
  - drop the ledger fetch: killed by "fetches mutation-ledger"
  - add a `TSL_MUTATION=nightly … 65-mutation` step: killed by "never runs Stryker"
  - drop either canary skip guard: killed by the stub-canary test
  - bare `grep -q skipped`: killed by the stub-canary test (`install skipped (already installed)`)
  - drop `set -o pipefail` in either canary: killed by the stub-canary test (`build fail` exit 1)
  - `--profile pr`: killed by "nightly profile"
  - drop `--seed`: killed by "nightly profile"
  - drop the record job's `if: always()`: killed by "record job"
  - drop `mutation-liveness` from `needs`: killed by "record job"
  - `contents: write`: killed by "read-only permissions"
- Deviations (for the reviewer):
  1. touches += `tests/nightly-workflow.test.ts` (§6.3: no other active task touches it). The acceptance asks for a fixture-ledger failure, and the DoD requires a regression test. `vitest.config.ts` gains only the `SPAWNING_TESTS` entry (§8 membership rule: the test spawns git and bash).
  2. The staleness bound is `STALE_DAYS` (7) imported from `scripts/mutation-runner.mjs`, D-15 decision 12's target. T-P2-108 (todo) has not bound one yet, and the workflow follows it when it does: one source, nothing hard-coded.
  3. "Runner heartbeat": T-P2-101's runner posts no heartbeat, and adding one is outside touches. The check fails when the ledger branch is absent (nothing posted) and otherwise judges liveness by attestation age. Consequence: a live runner whose `main` inputs have not changed for more than 7 days posts nothing, and the night goes red. Recommendation: T-P2-108 (staleness), or a filed follow-up, adds a runner heartbeat or a skip record to the ledger.
  4. The 7-night acceptance stays open and cannot be ticked before merge. Recording it needs: the merge; `main` and `mutation-ledger` pushed to `origin` (the runner writes only the local branch; CI reads `origin`); and front and translate attested. Today the ledger holds only tsir, and translate is not attestable until T-P2-100. Until then `mutation-liveness` is honestly red and no night is green. The orchestrator decides whether T-P4-08 merges now with the record left to a follow-up, or waits.
- Open: the record rows are appended by hand on `main` (README "Recording a night"). Each append needs a plan commit under the §5 lock, which §11.9 does not list explicitly; the orchestrator should confirm.

### 2026-12-12T01:20Z · wf47-rev-T-P4-08 · review → in-progress (changes requested)
- Step 1 (diff): files = nightly.yml, record page, the test, the task file, `vitest.config.ts` (`SPAWNING_TESTS` entry only, §8 membership rule); all inside touches as amended (§6.3, justified). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No §7 exception (a)/(b). Deviations 1 and 2 accepted (one source for the bound). Deviation 3 accepted as an approximation, with its consequence (a live runner on unchanged inputs goes red after 7 days) to be fixed by a heartbeat/skip record (finding 4).
- Step 2 (acceptance, re-run): `npx vitest run tests/nightly-workflow.test.ts tests/vitest-projects.test.ts` → 21 passed; js-yaml load → jobs drt, ts-canary, lean-canary, mutation-liveness, record. Liveness step extracted from the YAML against the real ledger → tsir ok, front MISSING, translate MISSING, exit 1 (reproduced). Shallow-clone probe (`git clone --depth 1` of main, then the job's `git fetch … mutation-ledger`) → full ledger history (2/2 commits), same output: the fetch works under `actions/checkout`'s depth 1. `pnpm ts-lean drt --profile nightly --seed 20261212 --jobs 4 --out .tmp/drt-nightly` → exit 0, PASS, 1 000 067 cases, 1467.9 s (one shard dominates again); the `drt` Summary step run on that report → `summary=pass: 1000067 cases, 0 divergences, 0 flaky, 0 harness, seed 20261212`.
- Step 3 (reviewer probes on nightly.yml, each restored):
  - `ledgerHead` guard → `if (false)`: killed ("ledger branch does not exist")
  - commit label → constant: killed ("past the bound … names it")
  - cron with 6 fields: killed (shape)
  - drop `--seed "$SEED"`: killed ("nightly profile")
  - local `STALE_DAYS = 30` in place of the import: killed (4 tests)
  - **SURVIVED** drop `|| Number.isNaN(Date.parse(…))` from the date check: no test. Probe ledger with translate dated `2026-13-45`: original → `translate: UNREADABLE`, exit 1; mutated → `translate: ok: … is NaN days old (<= 7)`, `liveness: PASS`, exit 0.
  - **SURVIVED** record verdict loop over `"$DRT"` only: 14 passed.
  - **SURVIVED** record verdict always green (`|| verdict=red` → `|| true`): 14 passed. The green rule, which the whole 7-night acceptance counts, is not tested.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 650 tasks valid (1 warning: stale tracker, by design on a branch). Load 2.85 to 9.98.
- Step 5: not run (changes requested). baseline-only: n/a.
- Findings (implementer):
  - [ ] F1. Test the `record` job's verdict: extract the record step's `run` from the YAML and run it in bash (as the liveness tests do) with `GITHUB_STEP_SUMMARY` set to a temp file; all four results `success` → row ends `**green** |`; each of `DRT`, `TS_CANARY`, `LEAN_CANARY`, `LIVENESS` set in turn to `failure`, `cancelled` and `skipped` (others `success`) → `**red**`; `DRT_SUMMARY` empty → `no report`. It must kill both survivors above.
  - [ ] F2. Add a fixture-ledger test with a well-formed but impossible date (`2026-13-45`) expecting `UNREADABLE` and exit 1, killing the `Number.isNaN` survivor.
- Findings (orchestrator / plan, not the implementer's to decide):
  - [ ] F3. The acceptance line "after H-10: 7 consecutive green runs recorded" cannot be met before the merge (it needs the merge, the push of `main` and `mutation-ledger`, front and translate attested (translate waits on T-P2-100), and 7 nights), and §7 lets a task reach review/done only with every box ticked. Recommendation: a plan commit files a follow-up task that owns the 7-night record (and the ledger push), and re-points this line to it; otherwise T-P4-08 cannot be approved.
  - [ ] F4. Recording a night is a hand edit of `.reports/tsl/nightly/README.md` on `main`, which is not a §11.9 plan-commit kind; the follow-up of F3 should own it (as task work on a branch) or the protocol should name it. The same follow-up (or T-P2-108) should add the runner heartbeat/skip record of deviation 3.
- Next review: re-run the 3 survivors and F1/F2 tests, steps 1 to 4 on the new diff, then the pre-merge gate (train) once F3 is settled.

### 2026-12-12T00:55Z · wf47-impl-T-P4-08 · in-progress → review
- Did (F1): `tests/nightly-workflow.test.ts` gains `record(env)`, which takes the `record` step's `run` from the YAML and runs it in `bash -e` with `GITHUB_STEP_SUMMARY` set to a temp file, and 3 tests. (1) All four results `success` → the row (stdout, exact regex) ends `| **green** |` and the same row is in the step summary. (2) Each of `DRT`, `TS_CANARY`, `LEAN_CANARY` and `LIVENESS` set in turn to `failure`, `cancelled` and `skipped`, the others `success` (12 cases) → `| **red** |`, no `**green**`, red in the summary. (3) An empty `DRT_SUMMARY` → `| failure (no report) |`, red.
- Did (F2): a fixture-ledger test with translate dated `2026-13-45` → `translate: UNREADABLE: the manifest of <12 hex> has no YYYY-MM-DD date`, no `NaN` in the output, `liveness: FAIL`, exit 1.
- Did (F3): filed **T-P4-16** "Nightly record: runner heartbeat in the liveness check, then 7 consecutive green nights recorded" (plan commit b40824d7 on `main`, under the §5 lock, §6 step 5; `--write`, then `--check-trackers` → exit 0, 651 tasks valid). It depends on T-P4-08 and T-P2-100, and owns the 7-night record and the request to the orchestrator to push `main` and `mutation-ledger`. T-P7-01 depends_on += T-P4-16. The P4 README lists it. This task's acceptance line is struck and re-pointed to T-P4-16 (ticked as moved, not as met). **Conflict for the orchestrator:** the DECISIONS-NEEDED H-10 resolution log (2026-12-03) says "the 7 consecutive green nights are still recorded by T-P4-08". This filing moves the record to T-P4-08's follow-up, as the reviewer recommended. The push and the enabling stay the orchestrator's. I did not edit DECISIONS-NEEDED; the orchestrator should confirm or amend that log line.
- Did (F4): T-P4-16 owns the record rows as task work on its own branch (`T-P4-16: record night <date>`), merged at the end, so no hand edit on `main` is needed. It also owns the runner heartbeat or skip record of deviation 3: touches `scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts` and the liveness step. Its acceptance names a fixture ledger with a stale attestation confirmed by a fresh heartbeat (passes) and one with a heartbeat for a different input hash (fails). The record page (`.reports/tsl/nightly/README.md`) now says this: the heading names T-P4-16, the "Recording a night" section points to T-P4-16's branch and no longer says "plan commit on `main`", the heartbeat is listed as a precondition, and the tests line names the record-step tests.
- Acceptance:
  - the YAML parses: `npx vitest run tests/nightly-workflow.test.ts tests/vitest-projects.test.ts` → 2 files, 25 passed (nightly 18: the 14 before plus 4 new)
  - liveness only, failing on a stale fixture ledger: unchanged, and now also on an impossible date (F2)
  - 7 nights: moved to T-P4-16 (F3 above)
  - `pnpm check` exits 0: deferred to §9 step 5. No §7 exception: the diff touches no `scripts/**`, `package.json`, lockfile, lakefile or schema, and `vitest.config.ts` only gains its `SPAWNING_TESTS` entry.
- Implementer mutations on nightly.yml. Each was applied, then `npx vitest run tests/nightly-workflow.test.ts` was run and the file restored (`git diff` on nightly.yml empty afterwards):
  - verdict loop over `"$DRT"` only (reviewer survivor): killed by "is red when any one job failed, was cancelled or was skipped"
  - `|| verdict=red` → `|| true` (reviewer survivor): killed by "is red when …" and "prints `no report` …"
  - drop `|| Number.isNaN(Date.parse(…))` (reviewer survivor): killed by "fails on a well-formed but impossible date (2026-13-45)"
  - `${DRT_SUMMARY:-no report}` → `${DRT_SUMMARY}`: killed by "prints `no report` …"
  - drop the `>> "$GITHUB_STEP_SUMMARY"` append of the record row: killed by "is green only when …" and "is red when …"
- Cheap gates (load 10.2 7.4 9.6): `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → exit 0, 650 tasks valid, 1 warning: stale tracker, by design on a branch (this branch predates b40824d7, so it does not see T-P4-16 yet). Generators: the diff touches no regenerated artifact.
- Pre-review gate: no `packages/<pkg>` in the diff. No check-step input of 71-76 changes. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → exit 0, "all steps passed" (10-plan-lint ok).
- Open: the reviewer rebases onto `main`, which now has b40824d7. The DECISIONS-NEEDED H-10 log line is the orchestrator's to reconcile (above).

### 2026-12-11T23:45Z · wf47-rev-T-P4-08 · review (approved (train))
- Rebased onto `main` b40824d7 (the T-P4-16 filing): no conflict; branch head before this entry c97b7665. Re-review after changes requested: steps 1 to 4 on the new diff, the finding-specific tests and mutations, then the pre-merge gate (merge train, §9.1; no solo exception: no §7 (a)/(b) diff, `vitest.config.ts` gains only its `SPAWNING_TESTS` entry, not an exit task, priority normal).
- Step 1 (diff): `git diff --name-only main...HEAD` → nightly.yml, the task file, the record page, the test, `vitest.config.ts` (`SPAWNING_TESTS` entry only); all inside touches as amended. Tracker diff on the branch → empty. F1 and F2 done as asked. F3: T-P4-16 exists on `main` (b40824d7: task file, P4 README, T-P7-01 depends_on += T-P4-16, tracker), depends on T-P4-08 and T-P2-100, owns the 7-night record and the push request; the struck acceptance line here points to it and is ticked as moved, not met. Accepted. F4: T-P4-16 owns the record rows as task-branch work and the runner heartbeat (acceptance names a stale attestation confirmed by a fresh heartbeat, and a heartbeat for a different input hash); the record page says so. Accepted. Deviation 1 (DECISIONS-NEEDED H-10 log line of 2026-12-03 still says "the 7 consecutive green nights are still recorded by T-P4-08") is a real conflict, the orchestrator's to amend; it does not block this task (the push and the enabling stay the orchestrator's as resolved). Deviation 2 (filing by the implementer): accepted, done under the §5 lock with both trackers and `--check-trackers` on `main`.
- Step 2 (acceptance, re-run on the rebased tree): `npx vitest run tests/nightly-workflow.test.ts tests/vitest-projects.test.ts` → 2 files, 25 passed; js-yaml load → jobs drt, ts-canary, lean-canary, mutation-liveness, record. The 7-night line is T-P4-16's. `pnpm check` exits 0: the train's (§9.1 step 4).
- Step 3 (reviewer probes on nightly.yml, each applied, the test file run, the file restored; `git status` clean afterwards):
  - verdict loop over `"$DRT"` only (previous survivor): killed ("is red when any one job …")
  - loop without `"$LIVENESS"`: killed (same)
  - `|| verdict=red` → `|| true` (previous survivor): killed ("is red …", "prints `no report` …")
  - `= success` → `!= failure` (cancelled/skipped would be green): killed ("is red …")
  - initial `verdict=red`: killed ("is green only when …")
  - drop `|| Number.isNaN(Date.parse(…))` (previous survivor): killed ("well-formed but impossible date (2026-13-45)")
  - record row `>> "$GITHUB_STEP_SUMMARY"` → `> /dev/null`: killed (green and red tests)
  - `${SHA:0:12}` → `$SHA`: killed (exact row regex)
  - `${DRT_SUMMARY:-no report}` → `${DRT_SUMMARY}`: killed ("no report")
  - drop the record job's `if: always()`: killed ("record job runs after every other job")
  - SURVIVED (nit, non-blocking): date regex `^\d{4}-\d{2}-\d{2}$` loosened to `/\d/`. Only truncated forms (`2026-12`, `2026`) then parse (as the 1st of the month/year); `2026-12-1`, `20261211`, `12/11/2026` still read NaN → UNREADABLE. Unreachable from the ledger writer (`mutation-ledger.mjs` writes `toISOString().slice(0, 10)`, check-step 66 verifies manifests). T-P4-16 edits this step and may add a `2026-12` fixture.
- Step 4 (cheap gates, load 6.0 to 8.9): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 651 tasks valid (1 warning: stale tracker, by design on a branch); generators: no regenerated artifact in the diff.
- Pre-merge gate (step 5, train): no `packages/<pkg>` in the diff (no package suite); no input of check-steps 71-76 changes; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → ok, all steps passed; `tests/vitest-projects.test.ts` + the classified file → passed (above). R4: the task lists no regenerated artifact. Full gate not run (train). baseline-only: n/a until the train's run.
- Verdict: approved (train). Status stays `review`.
train: ready

### 2026-12-12T00:07Z · wf47-impl-T-P4-08 · review → review (merge train wf47-train-1 bounce: reboard)
- Finding (train wf47-train-1): this branch is the green prefix below the train's culprit, but the train's single full gate ran only on the stack top, so no full gate covers this prefix; it must board the next train. Branch unchanged at fa7483d3; `main` unchanged at b40824d7 (merge base = `main` HEAD, no rebase needed).
- Did: no code change (the finding is not a defect of this diff). Re-ran the affected tests and the §7 cheap gates on the branch as it stands; this entry replaces the old `train: ready` tail, so a reviewer re-confirms and writes a fresh `train: ready` for the next train (the reviewer's line, not mine).
- Commands and results (load 1.2 to 1.4):
  - `npx vitest run tests/nightly-workflow.test.ts tests/vitest-projects.test.ts` → 2 files, 25 passed, exit 0.
  - js-yaml load of `.github/workflows/nightly.yml` → jobs drt, ts-canary, lean-canary, mutation-liveness, record.
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 651 tasks valid (1 warning: stale tracker, by design on a branch); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → ok.
  - `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No regenerated artifact, no `packages/<pkg>` and no check-step 71-76 input in the diff (no package suite or step to run).
  - `pnpm check` exits 0: deferred to §9 step 5 (the next train's full gate; no §7 (a)/(b) exception).
- Mutations: none new (no implementation change since the reviewer's step 3 probes above).
- Status: `review`.

### 2026-12-12T01:10Z · wf47-rev-T-P4-08 · review (approved (train), reboard)
- Re-review after the train wf47-train-1 bounce (green prefix, no full gate of its own). `main` = merge base = b40824d7, so no rebase was needed. The only change since my approval at fa7483d3 is the implementer's handoff entry (`git diff --stat fa7483d3 HEAD` → the task file, +12 lines). No §7 (a)/(b) exception (`vitest.config.ts` gains only its `SPAWNING_TESTS` entry), not an exit task, priority normal → train, not solo.
- Step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. The diff is unchanged and inside touches. The implementer's reboard deviation (header `review -> review`) is accepted: the train left the status at review. The DECISIONS-NEEDED H-10 log line is still the orchestrator's to amend (see the entry above). It does not block.
- Step 2 (acceptance, re-run): `npx vitest run tests/nightly-workflow.test.ts tests/vitest-projects.test.ts` → 2 files, 25 passed. js-yaml load → jobs drt, ts-canary, lean-canary, mutation-liveness, record.
- Step 3 (new independent probes on nightly.yml; each was applied, the test file run and the file restored; `git status` clean afterwards):
  - lean-canary skip guard `exit 1` → `exit 0`: killed ("each canary step, run with a stub canary …")
  - liveness PASS/FAIL message inverted: killed ("passes when the newest attestation … within the bound")
  - liveness `process.exit(failed ? 1 : 0)` → `process.exit(0)`: killed ("fails on a ledger … past the bound")
  - ts-canary guard pattern `": skipped ("` → `": SKIPPED ("`: killed ("each canary job runs its script and fails on a `skipped` result")
- Step 4 and the pre-merge gate (load 1.1 to 2.5): `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → exit 0, 651 tasks valid (1 warning: stale tracker, by design on a branch). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → all steps passed. The diff has no `packages/<pkg>`, no input of check-steps 71-76 and no regenerated artifact, so there is nothing for R4 to do.
- Full gate: not run here; the next train runs it (§9.1). baseline-only: n/a until then.
- Verdict: approved (train). Status stays `review`.
train: ready

### 2026-12-12T02:50Z · wf47-train-2 · review → done (merge train wf47-train-2)
- Train wf47-train-2 (§9.1), carrying T-P4-08 alone. Boarded at e0f6272e (handoff ended with `train: ready`). Stacked by cherry-pick onto `main` f3374d5a, clean; rebased onto `main` 1a3be9bf (T-P0-74 claim, plan-only) before the gate. R4: no regenerated artifact listed, nothing to regenerate.
- full gate: train wf47-train-2, `pnpm check` exit 0 (`run-check: all steps passed`) on stack top 4c0cd373 (base `main` 1a3be9bf); vitest 15601 passed, 3 failed = the 3 KNOWN-FAILURE evaluate-decision.differential tests only (baseline-only). Load 1.7 at start, up to about 12 during the run.
- Main moved during the gate (§9.1 step 6): 3f9df017, f930e4b2, 8d72b543, plan-only (T-P0-74 CCR reservation, T-P4-17 filing, `.plan/phases/P4-drt/README.md`, trackers); no package or touched file in common. Rebased the stack onto 8d72b543 (clean) and re-ran what they can affect: `node scripts/check-plan.mjs` → exit 0, 652 tasks valid (1 warning: stale tracker, by design off `main`); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → all steps passed.
- Ticks the "`pnpm check` exits 0" acceptance line. Status: `done`.
