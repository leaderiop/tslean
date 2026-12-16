---
id: T-P2-159
title: "Mutation runner cost calibration (D-20): a measured cost model replaces SURVEY_COST_FACTOR = 2, a hard in-run worker-h budget, measured manifest fields, concurrency up to 6 at load ≤ 6, and job use of an idle attestation slot"
phase: P2
lane: process
status: in-progress
owner: wf87-impl-T-P2-159
claimed_at: 2026-12-16T00:15:27Z
size: M
priority: critical-path
depends_on: [T-P2-156]
human_gate: null
touches:
  - "scripts/mutation-runner.mjs"
  - "scripts/mutation-ledger.mjs"
  - "tests/mutation-runner.test.ts"
  - "tests/mutation-runner-calibration*.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-159 — Mutation runner cost calibration, in-run budget and throughput

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** critical-path
> **Decision:** [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) decisions 1 and 2. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check. After it lands the orchestrator re-queues the refused surveys T-P2-150, T-P2-152 and T-P2-124 under their existing stop lines (D-20, Consequences).

## Goal

`scripts/mutation-runner.mjs` admits a survey on a cost model fitted to measured runs, stops any run whose measured worker-h reach its stop line, records what each run really cost, and runs faster when the machine is idle, without changing any mutant status, numerator or denominator.

## Why

D-20 facts: T-P2-151's survey projected 78.17 machine-h at `SURVEY_COST_FACTOR = 2` (netTime 39.1 h) and used 10.4 worker-h (5.19 h wall × concurrency 2): k = 0.27, so the factor overstates cost about 7.5×. On that factor the runner refused T-P2-124 (netTime 364.1 h, stop 641), T-P2-135 (122.9 h, stop 130), T-P2-152 (167.4 h, stop 230) and T-P2-150 (69.3 h, stop 100); each fits its existing stop line even at k = 0.6. After calibration the job slot is bound by load (it backed off at load 28 to 70 for hours on 2026-12-15).

## Read first

- D-20 decisions 1 and 2, its Facts and Soundness; D-16 decision 3; D-15 decisions 7 and 9; PROTOCOL §14 (mutation runs, the dedicated runner).
- `scripts/mutation-runner.mjs`: `SURVEY_COST_FACTOR`, `costProjection`, the survey and census paths that compare `projection.machineH` with `job.stopLine`, `concurrencyFor`, `MAX_CONCURRENCY`, `LOAD_LIMIT`, `slotAdmits`, `waitForSlot`, `executeJob`, `status`. `scripts/mutation-ledger.mjs`: the job manifest fields and `publish`.
- `tests/mutation-runner.test.ts` (the `concurrencyFor` table, the `SURVEY_COST_FACTOR` projection test, the slot tests).
- `mutation-ledger:jobs/T-P2-151-survey-1/manifest.json` and the runner's `jobs.log` for the 151 run (15:51:30Z to 21:02:59Z) as the fitting point.

## Deliverables

1. **Cost model.** `costProjection` returns machine-h = netTime-h × k with k = 0.155 + 0.665 σ, σ = 0.3 for admission (k ≈ 0.355). **Observed-k floor:** when a published manifest records a measured k ≥ 0.45, admission uses max(model k, max observed k × 1.25) until at least 3 surveys are measured, then max(model k, p90 of observed k). The projection record names the k used and where it came from.
2. **Measured fields.** Every job manifest records `measured: { wallMs, concurrencySamples, workerH, k }` (k = workerH ÷ netTime-h), for published, aborted and paused runs alike.
3. **Hard in-run budget.** While a job runs, the runner sums elapsed worker-h (wall time × live concurrency, sampled); when the sum reaches the job's stop line it stops the run and publishes `outcome: "aborted-over-budget"` with the partial measured fields, or pauses it resumable at an identical input hash under D-15 decision 7. No mutant status from an aborted run is published as a score.
4. **Throughput.** `concurrencyFor`: up to 6 at a 1-minute load ≤ 6, up to 4 at load ≤ 12 (as now), the existing back-off above 12. `slotAdmits`: a spool job may take the attestation slot while no attestation is queued or running; an attestation that becomes ready waits only for the running job's current stage, never for a whole queue. The cap of 2 runs and the load-24 guard are unchanged; the combined `pgrep` count still applies.
5. **PROTOCOL §14** in the same merge: remove the D-20 transition wording ("from T-P2-159's merge", "until then") from the mutation-runs and dedicated-runner bullets so they state the rules as in force; nothing else in §14 changes. Run `npx vitest run tests/check-plan.test.ts` before and after the edit.
6. `status` shows each job's k and worker-h.

## Instructions

1. Tests first (new tests in `tests/mutation-runner-calibration.test.ts`; existing pinned values in `tests/mutation-runner.test.ts` updated, never deleted), with fake clocks, fake load samples, fake process counters and fixture manifests. Never run Stryker in tests or in this session.
2. Never stop, restart or edit the live `tsl-mutation-runner` / `tsl-mutation-jobs` units or `~/.local/state/tsl-mutation-runner`; the orchestrator restarts them after the merge.
3. The runner still never takes `.git/tsl-main.lock` and never writes `main`.

## Acceptance criteria

- [ ] tests pin the model (k = 0.155 + 0.665 σ, σ 0.3 admits 151's netTime at about 13.9 machine-h), the observed-k floor (one k = 0.5 observed → admission k 0.625; three measured → p90), and the projection record's k source — `npx vitest run tests/mutation-runner-calibration.test.ts`
- [ ] tests show a run reaching its stop line in measured worker-h publishes `aborted-over-budget` with `measured` fields and no score, and a published run's manifest carries `measured {wallMs, concurrencySamples, workerH, k}`
- [ ] tests pin `concurrencyFor` at loads 0, 6, 6.5, 12, 15 and 24 (6, 6, 4, 4, 3, 1) and show a job taking the idle attestation slot while no attestation is queued, the sum of runs never above 2 under the combined `pgrep` count, and no stage starting at load > 24 — `npx vitest run tests/mutation-runner.test.ts tests/mutation-runner-calibration.test.ts`
- [ ] implementer mutations: removing the floor, the budget check and the "no attestation queued" condition each fail a test (`mutation -> killing test`)
- [ ] PROTOCOL §14 transition wording removed; `npx vitest run tests/check-plan.test.ts` green before and after (cite both)
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's, or the merge train §9.1)

## Pitfalls

- Calibration must stay score-neutral: it changes whether and how long a run proceeds, never a status (D-20 Soundness).
- A projection is never a measurement; the in-run budget is what bounds a model error.
- Do not raise the §14 cap of 2 or the load-24 guard; slot borrowing never lets a third run start.
- An aborted or paused run is not a survey result and never feeds an area acceptance.

## Out of scope

- Per-test cost (T-P2-160); the sequencer (T-P2-161); re-queuing jobs in `.plan/mutation-jobs.json` (orchestrator, after the merge); cross-commit status reuse and `isInputPath` narrowing (deferred by D-20).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 · plan-editor-d20 · created
- Filed from [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) decisions 1 and 2 (owner-delegated agent panel, 2026-12-16).

### 2026-12-16 · orchestrator · touches amended (D-19 §6.3)
- Removed `.plan/PROTOCOL.md` from touches: T-TRK-42 holds it, and this task's only PROTOCOL change is removing the "from T-P2-159's merge" transition wording in §14. The orchestrator makes that plan edit itself after the merge. Do not edit PROTOCOL.md on the branch; name the wording to remove in your handoff.

