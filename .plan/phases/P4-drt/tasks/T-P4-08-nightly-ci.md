---
id: T-P4-08
title: "Nightly CI: DRT nightly profile, canaries, 7-day record"
phase: P4
lane: drt
status: review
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
- [ ] after H-10: 7 consecutive green runs recorded
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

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
