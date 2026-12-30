# Nightly CI record (T-P4-08; the record is T-P4-19's)

The record of the scheduled workflow [`.github/workflows/nightly.yml`](../../../.github/workflows/nightly.yml): one row per night. The cutover checklist ([ARCHITECTURE §5](../../../.plan/ARCHITECTURE.md), T-P7-01) needs **7 consecutive green nights**.

## What a night runs

| Job | What it does | Green when |
|---|---|---|
| `drt` | `pnpm ts-lean drt --profile nightly --seed <YYYYMMDD> --jobs 4` (≥ 10⁶ cases over the whole corpus, Node vs the Lean oracle; TSL-S3, ADR-EL-014). The seed is the night's UTC date, so each night runs new cases and any night replays with the same seed. Report uploaded as the `drt-nightly` artifact. | the command exits 0: 0 divergences, 0 flaky, 0 harness errors, the 10⁶ floor met |
| `ts-canary` | `sh scripts/ts-canary.sh` against the newest `typescript` 7.x (RISKS R-2, T-P0-17). Log uploaded as `ts-canary`. | `shape: ok, behaviour: ok`, or exactly the failure that `scripts/ts-canary-known.txt` names; a `skipped` result fails (CI has network), and so does a candidate that passes while a failure is named |
| `lean-canary` | `sh scripts/lean-canary.sh` against the newest Lean release candidate, else release (RISKS R-1, T-P1-11). Log uploaded as `lean-canary`. | `canary: build pass`, or exactly the failure that `scripts/lean-canary-known.txt` names (a notice with its task); a `skipped` result fails, and so does a candidate that passes while a failure is named |
| `mutation-liveness` | A liveness check of the T-P2-101 mutation runner **only** (D-15, re-scope of 2026-12-02): fetches `mutation-ledger` from `origin` and runs `liveness` of `scripts/mutation-runner.mjs`, which reads the manifest date of the newest attestation of `tsir`, `front` and `translate` and the runner's heartbeat of each (`heartbeat/<pkg>.json`, T-P4-16). It never runs Stryker, and its result is never a mutation score (scores are attestations, verified by check-step 66; enforcement is T-P2-108). | each package has an attestation, and its newest one is at most `STALE_DAYS` (7, `scripts/mutation-runner.mjs`, D-15 decision 12's target) days old **or** a heartbeat at most `STALE_DAYS` days old confirms that attestation's input hash (the runner posts one when it skips a package whose `main` inputs are already attested, at most once per package, day and input hash); a heartbeat alone, without an attestation, never passes; the bound moves to T-P2-108's when that task binds one. **While D-21 holds** (`MUTATION_DEFERRED` of `scripts/lib/check-profile.mjs`) the runner is stopped on purpose: the job is green, says "deferred by D-21", and lists what it found without judging it |
| `compiled-programs` | `node scripts/lean-of-recordings.mjs --jobs 4`: Lean compiles every recorded program of the translator's tests and every fixture project, as the translator emits them (T-P6-722). | Lean accepts each one but those that `REFUSED` in the script names, with the reason |
| `record` | Runs after the five, also when one failed, and prints the night's row (job log and run summary). | — |

A night is **green** when all five jobs succeed (the `record` job's verdict column); a row whose liveness was deferred, or a canary with its known failure, says so. Tests: `tests/nightly-workflow.test.ts` (shape; the liveness step run against fixture ledgers, with and without a heartbeat; the `record` step run with each job result: green only when all five are `success`, red on any `failure`, `cancelled` or `skipped`) and `tests/mutation-runner.test.ts` (the runner posts the heartbeat; `liveness` on the runner's own ledger).

## The report comes back

`node scripts/fetch-nightly-report.mjs` commits the report of the newest night whose job `drt` is green as `.reports/tsl/drt/nightly.json`, whatever the other jobs say (T-P6-501). It checks the repository, the workflow, the commit, the verdict, the number of cases and the date. `--check-age` says how old the committed one is, which counts at a phase exit and at a release only.

## Preconditions (before the first green night can be recorded)

- `main` is pushed and the workflow enabled (H-10: resolved 2026-12-03, the orchestrator pushes and enables it). Done 2026-12-12: the orchestrator pushed `main` and `mutation-ledger` to `origin`, and the scheduled workflow is active on GitHub.
- `mutation-ledger` is pushed to `origin` with every new attestation: the runner writes only to the local branch (T-P2-101), and the CI job reads `origin`.
- The runner has attested `front` and `translate`. On 2026-12-12 the local ledger holds only `tsir` (da5c014bbfb4, 2026-12-11), and the runner's systemd timer is not installed (it stays so until H-16 is answered); T-P2-100's audit profile (done) makes translate attestable. Until the runner runs again and attests both, `mutation-liveness` is red (`front: MISSING`, `translate: MISSING`) and no night is green.
- The runner posts a heartbeat the liveness step accepts (T-P4-16): a live runner whose `main` inputs have not changed for more than `STALE_DAYS` attests nothing new, but its daily heartbeat keeps the night green.

## Recording a night

After each scheduled run, copy the row the `record` job printed (`gh run view <run id> --log --job <record job id>`, or the run summary) to the end of the table below, oldest first, as a commit on T-P4-19's task branch (`T-P4-19: record night <date>`; it is task work, not a plan commit on `main`), merged when 7 consecutive green nights are recorded. Do not edit or remove a recorded row; a red night resets the consecutive count.

## Record

| Night (UTC) | Run | Commit | DRT | TS canary | Lean canary | Mutation liveness | Compiled programs | Night |
|---|---|---|---|---|---|---|---|---|

No night recorded yet. Consecutive green nights: **0 / 7**.
