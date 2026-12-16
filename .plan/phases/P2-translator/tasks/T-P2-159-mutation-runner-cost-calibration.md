---
id: T-P2-159
title: "Mutation runner cost calibration (D-20): a measured cost model replaces SURVEY_COST_FACTOR = 2, a hard in-run worker-h budget, measured manifest fields, concurrency up to 6 at load ≤ 6, and job use of an idle attestation slot"
phase: P2
lane: process
status: done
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

> **Status:** `done` · **Size:** M · **Lane:** process · **Priority:** critical-path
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

- [x] tests pin the model (k = 0.155 + 0.665 σ, σ 0.3 admits 151's netTime at about 13.9 machine-h), the observed-k floor (one k = 0.5 observed → admission k 0.625; three measured → p90), and the projection record's k source — `npx vitest run tests/mutation-runner-calibration.test.ts`
- [x] tests show a run reaching its stop line in measured worker-h publishes `aborted-over-budget` with `measured` fields and no score, and a published run's manifest carries `measured {wallMs, concurrencySamples, workerH, k}`
- [x] tests pin `concurrencyFor` at loads 0, 6, 6.5, 12, 15 and 24 (6, 6, 4, 4, 3, 1) and show a job taking the idle attestation slot while no attestation is queued, the sum of runs never above 2 under the combined `pgrep` count, and no stage starting at load > 24 — `npx vitest run tests/mutation-runner.test.ts tests/mutation-runner-calibration.test.ts`
- [x] implementer mutations: removing the floor, the budget check and the "no attestation queued" condition each fail a test (`mutation -> killing test`)
- [ ] PROTOCOL §14 transition wording removed; `npx vitest run tests/check-plan.test.ts` green before and after (cite both)
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's, or the merge train §9.1)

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

### 2026-12-16T03:20Z · wf87-impl-T-P2-159 · in-progress → review
- Claimed in `9cbaae9de` (load 22.86 at claim, after waiting for the load-24 guard); branch `tsl/T-P2-159-mutation-runner-cost-calibration`, worktree `../tsl-T-P2-159`. Touches on `main` (D-19, amended `6dc39a89d`) respected; `vitest.config.ts` changes only `SPAWNING_TESTS` (adds `tests/mutation-runner-calibration.test.ts`, §8 membership hunk).
- Did (D-20 decisions 1 and 2), `scripts/mutation-runner.mjs`:
  - **Cost model** (deliverable 1): `SURVEY_COST_FACTOR` removed; `COST_MODEL {base 0.155, slope 0.665, sigma 0.3}`, `modelK()`; `admissionK(observed)` applies the observed-k floor (trigger 0.45; < 3 measured surveys: max × 1.25; ≥ 3: p90 by nearest rank) and returns `{ k, source: { rule: model | max-observed-x1.25 | p90-observed, model, sigma, floor, observed } }`; `observedKs(records)` reads only published survey records with a finite `measured.k`; `costProjection` returns `{ mutants, netTimeMs, k, kSource, machineH }`. `executeJob` admits surveys and censuses at `admissionK(observedKs(jobRecords(repo)))`.
  - **Measured fields** (deliverable 2): `workMeter` (injectable clock); every job record (published, aborted-over-budget, failed, refused, projection-above-stop-line) carries `measured { wallMs, concurrencySamples, workerH, k }` (k = workerH ÷ netTime-h, null without netTime). Enumeration stages meter at concurrency 1 (the dry run), runs at their admitted concurrency; back-off waits count no worker time.
  - **Hard in-run budget** (deliverable 3): `meteredStage` samples every `METER_SAMPLE_MS` (60 s); when the job's worker-h reach `job.stopLine` it aborts the stage's AbortSignal and throws `BudgetExceeded`; a job whose budget is used up starts no further stage; a stage that ignores the abort still yields no status. The record is `outcome: "aborted-over-budget"` with partial `measured`, the projection and concurrency, no report, no evidence, no score. **Deviation:** the "pause resumable at an identical input hash" alternative is not implemented; the abort path is (the task allows either).
  - `scripts/mutation-ledger.mjs`: `spawnWorker` (new seam) runs a worker given an AbortSignal in a process group of its own and stops the whole group (`stopWorker`: SIGTERM, SIGKILL after 30 s unless exited); an already-aborted signal spawns nothing; `coldRun`/`seededRerun` pass `options.signal`. Without a signal behaviour is unchanged (attestation runs pass none).
  - **Throughput** (deliverable 4): `MAX_CONCURRENCY` 6, `BUSY_CONCURRENCY` 4, `IDLE_LOAD` 6; `concurrencyFor` gives 6, 6, 4, 4, 3, 1 at loads 0, 6, 6.5, 12, 15, 24. `slotAdmits("job", …)` borrows the attestation slot only when `attestationIdle === true` (no live holder of the runner lock: no attestation queued, waiting or running) and no attestation run is live; the cap of 2 and the load-24 guard are unchanged (`total >= cap` still refuses). `slotCounts(stateDir)` supplies `attestationIdle`; an attestation that becomes ready waits only for the job's current stage (the job's next stage sees the lock and stops borrowing).
  - **status** (deliverable 6): each finished job line shows `, <workerH> worker-h, k <k>`.
  - **PROTOCOL §14** (deliverable 5): not edited on the branch (touches amended `6dc39a89d`, T-TRK-42 held it). For the orchestrator's plan edit after the merge, the transition wording to remove: in the *Mutation runs* bullet, "from T-P2-159's merge ([D-20](…) decision 2)" and "(until then, the fixed split)"; in the *dedicated mutation runner* bullet, "and from T-P2-159's merge up to **6** at load ≤ 6 (D-20 decision 2; until then, at most 4)" → state "and up to **6** at load ≤ 6 (D-20 decision 2)", and "From the same merge a survey is admitted" → "A survey is admitted". `npx vitest run tests/check-plan.test.ts` before and after is the orchestrator's (no PROTOCOL change here).
- Acceptance:
  - model, floor, k source: `npx vitest run tests/mutation-runner-calibration.test.ts` → exit 0, 15 passed (151's netTime 140,714,164 ms → 13.86 machine-h, "13.9"; one k 0.5 → 0.625; three measured → p90 0.5, ten → 0.9; projection record `kSource.rule` model / max-observed-x1.25 on the ledger path).
  - aborted-over-budget and measured fields: same file (stop line 2 at concurrency 6 → stopped at the second 10-min sample, `measured.workerH` 2, `wallMs` 20 min, no report/evidence/score on the ledger; published run carries `measured` with wallMs 60 min, workerH 3.5, k 1.75).
  - concurrency/slots: `npx vitest run tests/mutation-runner.test.ts tests/mutation-runner-calibration.test.ts` → exit 0, 2 files, 111 passed (loads 0, 6, 6.5, 12, 15, 24 → 6, 6, 4, 4, 3, 1; job borrows only with `attestationIdle`; exhaustive sum ≤ 2; waitForSlot never reads the run counter at load > 24).
  - Existing pinned values in `tests/mutation-runner.test.ts` updated, none deleted: concurrency table (now 6 at load 0 and 6), projection records (`factor` → `k`, `kSource`), stop lines 0.0001 → 0.00001 where a test needs a projection above its stop line (the calibrated 1000 ms projection is 0.0000985 machine-h), the census `machineH` 1 → 0.5 × k, survey `TSL_STRYKER_CONCURRENCY` "4" → "6" at load 0, status lines with `0.00 worker-h, k 0.000` (quietJobs gets a fixed meter clock), census enumerate options gain `signal`.
- Implementer mutations (each applied alone, `npx vitest run tests/mutation-runner-calibration.test.ts`):
  - M1 floor removed (`admissionK` always the model) → killed by "the observed-k floor …" and "a job is admitted at the observed-k floor …"
  - M2 in-run budget check removed (no abort at the stop line) → killed by "a run whose measured worker-h reach its stop line …", "a stage that ignores the stop …", "meteredStage …"
  - M2b pre-stage budget check removed → killed by "meteredStage: no stage starts once the budget is reached …"
  - M3 "no attestation queued" condition removed (`attestationIdle` ignored) → killed by "a job takes the idle attestation slot …" and "a job stage borrows the idle slot …"
  - M4 idle tier removed (4 at load ≤ 6) → killed by "concurrencyFor: 6 up to load 6 …" and the two measured-fields tests
  - M5 observedKs outcome filter removed → killed by "observedKs reads only the published surveys' measured k"
  - M6 `slotCounts` idle always true → killed by "slotCounts: the attestation slot is idle only while …"
  - M7 p90 rule replaced by max × 1.25 → killed by "the observed-k floor …"
  - M8 result of a stopped stage used → killed by "a stage that ignores the stop …" and "meteredStage …"
  - M9 `measured` dropped from the record → killed by both measured-fields tests
  - L1 abort listener removed, L2 worker not detached, L3 "aborted" status not reported, L5 pre-aborted signal still spawns → each killed by "an aborted signal stops the worker's whole group, its grandchild included …"; L4 SIGKILL guard removed → killed by "stopWorker signals the worker's whole process group …". No survivors.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (728 tasks valid, 29 warnings, none for T-P2-159). No generator output can change (scripts/runner only).
- Pre-review gate (no `packages/*` touched): affected vitest files `npx vitest run tests/mutation-runner.test.ts tests/mutation-runner-calibration.test.ts tests/mutation-ledger.test.ts tests/mutation-timeouts.test.ts tests/mutation-incremental.test.ts tests/mutation-gate.test.ts tests/mutation-scope.test.ts tests/nightly-workflow.test.ts tests/vitest-projects.test.ts` → exit 0, 9 files, 364 passed (load 19.38 at start). No Stryker run was started outside the committed fixture tests (§14 exception), each after the load-24 guard.
- Full check (§7 exception (a), the implementer's one run): `pnpm check` in the worktree → exit 0, "run-check: all steps passed"; vitest 524 files, 3 failed / 16,696 passed, the 3 failures being the known `evaluate-decision.differential` KNOWN-FAILURE baseline. baseline-only: yes. Load at start 22.94. The primary checkout's acceptance line "`pnpm check` exits 0" stays the reviewer's (§9 step 5, solo merge).
- Touches: `git diff --name-only main...HEAD` = the task file, `scripts/mutation-ledger.mjs`, `scripts/mutation-runner.mjs`, `tests/mutation-runner-calibration.test.ts`, `tests/mutation-runner.test.ts`, `vitest.config.ts` (`SPAWNING_TESTS` hunk only). No tracker edits.
- Note (§11.10-style): my first run of the two runner test files started at load 25.70 (I read the load but did not gate on it); every later run waited for load ≤ 24 and fewer than 3 Stryker runs.
- Open: none. Next: after the merge the orchestrator removes the §14 transition wording (above), restarts the runner units, and re-queues T-P2-150, T-P2-152, T-P2-124 (D-20 Consequences).


### 2026-12-16T03:55Z · wf87-rev-T-P2-159 · review → in-progress (changes requested)
- §9 step 1: diff read against Deliverables, Out of scope, Pitfalls and D-20 decisions 1 and 2. Tracker diff vs main empty; `node scripts/check-plan.mjs --touches-diff T-P2-159` → exit 0 (6 paths, all inside touches on main; `vitest.config.ts` is the `SPAWNING_TESTS` hunk only). Deviations accepted: abort-only budget (the deliverable allows abort *or* pause); PROTOCOL §14 left to the orchestrator per amendment `6dc39a89d` (its acceptance line stays open until that plan edit). Existing pinned values in `tests/mutation-runner.test.ts` updated, none deleted or weakened. Score neutrality holds: no status, numerator or denominator path changed; an aborted record carries no report, evidence or score.
- §9 step 2: `npx vitest run tests/mutation-runner.test.ts tests/mutation-runner-calibration.test.ts` → exit 0, 2 files, 112 passed (load 11.29).
- §9 step 3, reviewer mutation probes (each alone, same two files): 15 run, 13 killed, **2 survivors**.
  - killed: R2 observedKs kind filter dropped; R4 `<` → `<=` on OBSERVED_K_P90_AFTER; R5 p90 rank off by one; R6 meter ignores concurrency; R7 budget `>=` → `>`; R8 idle tier `<=` → `<`; R11 executeJob admits at `admissionK([])`; R12 slotCounts idle inverted; R14 BudgetExceeded rethrown (record `failed`); R15 `kill(pid)` instead of the group; R16 `measured` only on published records; R17 floor margin ×1.25 dropped; R19 aborted record given a score.
  - **survived R18**: `admissionK`, `if (floor <= model) return { k: model, source }` → `return { k: floor, source }`. All 112 pass. The test "A floor below the model keeps the model" asserts only `source` (`rule: "model", floor: 0.1`), never `k`. Reachable: observed `[0.46, 0.1 × 10]` → p90 0.1, the mutant admits at k 0.1, below the model's 0.3545 (anti-conservative admission; the deliverable's max(model k, p90)).
  - **survived R3**: `k >= OBSERVED_K_TRIGGER` → `k > OBSERVED_K_TRIGGER`. The tests use 0.44, 0.46 and 0.5, never the boundary 0.45 the deliverable names ("k ≥ 0.45").
- §9 step 4, cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (728 valid, 29 warnings, stale-tracker warning expected on a branch); `npx vitest run tests/vitest-projects.test.ts tests/mutation-ledger.test.ts` → 0, 65 passed.
- Not run: §9 step 5 (rebase, full gate), since the outcome is not approve.
- Findings (checklist):
  - [ ] F1 (R18 survivor): in `tests/mutation-runner-calibration.test.ts`, the "floor below the model" case asserts `k` too (`expect(admissionK([...]).k).toBe(modelK())`), so returning the floor below the model fails a test. Re-run R18 and record `mutation -> killing test`.
  - [ ] F2 (R3 survivor): add the boundary case: one observed k of exactly 0.45 triggers the floor (k = 0.5625, rule `max-observed-x1.25`). Re-run R3 and record `mutation -> killing test`.
  - [ ] F3 (optional, no change required): `observedKs` leaves out `aborted-over-budget` records. Their partial k is a lower bound of the true k (the run stopped at its stop line, so it is at least the admission k), so counting them would only raise the floor. D-20 says "when a k ≥ 0.45 is observed"; the task says "a published manifest". Either keep the current reading and state it in the handoff, or count aborted surveys' k as a floor input; do not count them toward the "3 surveys measured" p90 threshold.

### 2026-12-16T04:20Z · wf87-impl-T-P2-159 · in-progress → review
- Did: answered the review (test-only change; `scripts/**` unchanged since the reviewed commit, so no new full check is due under §7 (a): the implementer's one full run stands).
  - F1: in "the observed-k floor …" the floor-below-the-model case (observed `[0.46, 0.1 × 10]`, p90 0.1) now asserts `k` equals `modelK()` as well as `source` (`rule: "model", floor: 0.1`).
  - F2: added the boundary case: one observed k of exactly 0.45 → `rule: "max-observed-x1.25"`, `k` and `source.floor` 0.5625 (`toBeCloseTo`, 12 digits).
  - F3 (optional): kept the "published manifest" reading. `observedKs` counts only published surveys' measured k, as the deliverable says ("when a published manifest records a measured k ≥ 0.45"); an `aborted-over-budget` record is already bounded by the in-run budget and its partial k is not a survey measurement (Pitfalls: "an aborted or paused run is not a survey result"). Counting aborted k as a floor-only input remains a possible follow-up; not done here.
- Mutations (each applied alone to `scripts/mutation-runner.mjs`, then restored; `npx vitest run tests/mutation-runner-calibration.test.ts`):
  - R18 `if (floor <= model) return { k: model, source }` → `return { k: floor, source }` → killed by "the observed-k floor: one k of 0.5 admits at 0.625; three measured surveys admit at their p90; below 0.45 the model stands" (1 failed / 14 passed)
  - R3 `k >= OBSERVED_K_TRIGGER` → `k > OBSERVED_K_TRIGGER` → killed by the same test (1 failed / 14 passed)
- Acceptance / gates:
  - `npx vitest run tests/mutation-runner.test.ts tests/mutation-runner-calibration.test.ts` → exit 0, 2 files, 112 passed (load 12.51)
  - `npx vitest run tests/vitest-projects.test.ts tests/mutation-ledger.test.ts` → exit 0, 65 passed
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (728 valid, 29 warnings; stale-tracker warning expected on a branch)
  - `pnpm check` exits 0: deferred to §9 step 5 (the implementer's exception (a) run is recorded in the 03:20Z entry, baseline-only: yes).
- Open: none. PROTOCOL §14 wording removal stays the orchestrator's post-merge plan edit (see the 03:20Z entry).

### 2026-12-16T05:10Z · wf87-rev-T-P2-159 · review → in-progress (changes requested)
- §9 step 1: new diff `d4d8ba5d4` is test-only (`tests/mutation-runner-calibration.test.ts` and the handoff). F1 and F2 are answered as asked. F3 (optional) kept as published-only with a reason: accepted. Tracker diff vs main is empty. `node scripts/check-plan.mjs --touches-diff T-P2-159` → exit 0 (6 paths, all inside touches on main).
- §9 step 2: `npx vitest run tests/mutation-runner.test.ts tests/mutation-runner-calibration.test.ts` → exit 0, 2 files, 112 passed.
- §9 step 3, finding-specific and new reviewer mutation probes, each applied alone to `scripts/mutation-runner.mjs` and run against the same two files: 12 run, 6 killed, **2 real survivors**, 4 judged equivalent or out of reach.
  - killed: R18 (floor below the model returned): 2 failed. R3 (`>=` → `>` on the trigger): 1 failed. R23 (p90 rank `ceil` → `floor`): 1 failed. R28 (`slotCounts` idle always true): 1 failed. R29 (meter ignores concurrency): 3 failed.
  - **survived R20**: `admissionK`, `Math.max(...ks) * OBSERVED_K_MARGIN` → `ks[0] * OBSERVED_K_MARGIN`. All 112 pass. Every "few" test has one observed k, or the max first. This can happen in real use: two published surveys sorted by id as `[0.3, 0.5]` admit at 0.375 instead of 0.625, under the "max observed k × 1.25" in deliverable 1. That admission is anti-conservative.
  - **survived R26**: `meteredStage`'s `finally` without `meter.end()`. All 112 pass. The worker time from the last periodic sample to the end of the stage is never added. The next `begin` overwrites `current`, and `wallMs` falls back to `now()`. This happens on every run whose stage does not end on a sample tick. Example: a 90 s stage at concurrency 6 with 60 s samples records 0.10 worker-h, not 0.15. The k fed back into the observed-k floor is then understated, which is anti-conservative (deliverable 2). The fake clocks in the tests end every stage exactly on a sample, so the tail is never measured.
  - judged equivalent or out of reach (no change asked): R24 (borrow without `attestation === 0`): `slotCounts` gives attestation 0 whenever `attestationIdle` is true. R25 (pre-stage budget `>=` → `>`): differs only at exact float equality, and the first in-stage sample still stops it. R21 (`k > 0` filter dropped): a published survey always has positive worker-h. R27 (`netTimeMs > 0` dropped): k becomes Infinity or NaN rather than null, which serialises to the same JSON `null`, and `observedKs` drops it because of `Number.isFinite`.
- §9 step 4, cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (728 valid, 29 warnings, the stale-tracker warning expected on a branch); `npx vitest run tests/vitest-projects.test.ts tests/mutation-ledger.test.ts` → 0, 65 passed.
- Not run: §9 step 5 (rebase, full gate), because the outcome is not approve.
- Findings (checklist):
  - [ ] F4 (R20 survivor): add an admission case with two observed k values where the largest is not first by id (for example `[{ id: "a", k: 0.3 }, { id: "b", k: 0.5 }]` → k 0.625, rule `max-observed-x1.25`). Re-run R20 and record `mutation -> killing test`.
  - [ ] F5 (R26 survivor): add a `workMeter`/`meteredStage` test whose stage ends between two sample ticks (for example a 90 s stage at concurrency 6 with `sampleEvery` 60 s). It asserts `measured.workerH` 0.15 and `wallMs` 90 000, and a second stage that follows starts from the first stage's full total. Re-run R26 (`meter.end()` removed from the `finally`) and record `mutation -> killing test`.

### 2026-12-16T06:00Z · wf87-impl-T-P2-159 · in-progress → review
- Did: answered the review F4 and F5 (test-only change in `tests/mutation-runner-calibration.test.ts`; `scripts/**` unchanged since the reviewed commit, so no new full check is due under §7 (a): the implementer's one full run in the 03:20Z entry stands).
  - F4: in "the observed-k floor …", added `admissionK([{ id: "a", k: 0.3 }, { id: "b", k: 0.5 }])` → `k` 0.625, `source.rule` `max-observed-x1.25`, `source.floor` 0.625 (largest k not first by id).
  - F5: new test "meteredStage: a stage that ends between two sample ticks counts its tail, and the next stage starts from the full total". Its clock fires the periodic tick only on whole 60 s samples: a 90 s stage at concurrency 6 → `workerH` 0.15 and `measured.wallMs` 90 000; a following stage at stop line 0.15 is not started (from 0.10 it would be); a later 30 s stage at concurrency 2 runs on from the full total (0.15 + 1/60 worker-h, wallMs 120 000).
- Mutations (each applied alone to `scripts/mutation-runner.mjs`, then restored, `git diff` empty; `npx vitest run tests/mutation-runner-calibration.test.ts`):
  - R20 `Math.max(...ks) * OBSERVED_K_MARGIN` → `ks[0] * OBSERVED_K_MARGIN` → killed by "the observed-k floor: one k of 0.5 admits at 0.625; three measured surveys admit at their p90; below 0.45 the model stands" (1 failed / 15 passed)
  - R26 `meter.end()` removed from `meteredStage`'s `finally` → killed by "meteredStage: a stage that ends between two sample ticks counts its tail, and the next stage starts from the full total" (1 failed / 15 passed)
- Acceptance / gates:
  - `npx vitest run tests/mutation-runner-calibration.test.ts` → exit 0, 16 passed (load 17.97)
  - `npx vitest run tests/mutation-runner.test.ts tests/mutation-runner-calibration.test.ts` → exit 0, 2 files, 113 passed (112 + the F5 test)
  - `npx vitest run tests/mutation-runner.test.ts tests/mutation-runner-calibration.test.ts tests/mutation-ledger.test.ts tests/vitest-projects.test.ts` → exit 0, 4 files, 178 passed (load 19.42)
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (728 valid, 29 warnings; stale-tracker warning expected on a branch); `node scripts/check-plan.mjs --touches-diff T-P2-159` → 0 (6 paths, all inside touches on main)
  - `pnpm check` exits 0: deferred to §9 step 5 (the implementer's exception (a) run is recorded in the 03:20Z entry, baseline-only: yes).
- Open: none. PROTOCOL §14 wording removal stays the orchestrator's post-merge plan edit (see the 03:20Z entry).

### 2026-12-16T07:45Z · wf87-rev-T-P2-159 · review → done (approved, train: solo)
- Solo merge: the diff touches `scripts/**` (§7 exception (a)), so §9 step 5 runs the full gate once here and merges (train: solo).
- §9 step 1: the new diff `114819d52` changes only `tests/mutation-runner-calibration.test.ts` and the handoff. F4 and F5 are answered as asked. The tracker diff vs main is empty. `node scripts/check-plan.mjs --touches-diff T-P2-159` → exit 0. Deviations, as accepted in the earlier rounds: the budget aborts and does not pause (the deliverable allows either), and the PROTOCOL §14 wording is left to the orchestrator's post-merge plan edit (amendment `6dc39a89d`). That acceptance line stays open for that edit; the wording to remove is named in the 03:20Z entry.
- §9 step 2: `npx vitest run tests/mutation-runner.test.ts tests/mutation-runner-calibration.test.ts` → exit 0, 2 files, 113 passed (load 15.84).
- §9 step 3: reviewer mutation probes, each applied alone to `scripts/mutation-runner.mjs` and restored (`git diff` empty), run against the same two files. 6 run, 5 killed, 1 low-impact survivor.
  - R20 `Math.max(...ks)` → `ks[0]`: killed by "the observed-k floor …" (1 failed).
  - R26 `meter.end()` removed from `meteredStage`'s `finally`: killed by "meteredStage: a stage that ends between two sample ticks …" (1 failed).
  - R30 `end()` without its closing `sample()`: killed by the same meteredStage test (1 failed).
  - R32 `Math.max` → `Math.min` in the floor: killed by "the observed-k floor …" (1 failed).
  - R33 `first ??= t` → `first = t`: killed by "a published run's manifest carries measured …" and the meteredStage test (2 failed).
  - Survived R31: `lastEnd = current.last` removed from `end()`, so `wallMs` falls back to `now()` when the record is written. This adds only the post-stage time (report and publish) to `wallMs`. No code reads `wallMs` (`grep -n wallMs scripts/*.mjs`): it is informational and not an input to k, the budget or admission. Judged low impact and no change asked. A follow-up could pin `wallMs` with a clock that advances after the last stage.
- §9 step 4, cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (728 valid, 29 warnings; the stale-tracker warning is expected on a branch); `npx vitest run tests/vitest-projects.test.ts tests/mutation-ledger.test.ts` → 0, 65 passed.
- §9 step 5: R4 does not apply, because the task lists no regenerated artifact. Full gate, run once at `main` `9cbaae9de` with the branch on top: `pnpm check` → exit 0, "run-check: all steps passed". vitest: 524 files, 3 failed / 16,697 passed. The 3 failures are the known `tests/differential/evaluate-decision.differential.test.ts` KNOWN-FAILURE baseline. **baseline-only: yes**. Load at the start was 11.29.
- Main moved during the gate (`9cbaae9de` → `a1b87e53b`: the train wf86-train-1 merges of T-P6-50 and T-P0-46, plus plan claims and amends). Those commits touch `packages/front`, `packages/translate`, proofs, spec and `vitest.config.ts` (`SPAWNING_TESTS`). They touch no `scripts/**` and no mutation test, and this task touches no package, so per §9 step 3 only what they can affect is re-run. I rebased onto `a1b87e53b` cleanly; the `SPAWNING_TESTS` hunk is still one line. Then: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (729 valid, 27 warnings); `--touches-diff T-P2-159` → 0; `npx vitest run tests/mutation-runner.test.ts tests/mutation-runner-calibration.test.ts tests/mutation-ledger.test.ts tests/vitest-projects.test.ts tests/mutation-timeouts.test.ts tests/mutation-incremental.test.ts tests/mutation-gate.test.ts tests/mutation-scope.test.ts tests/nightly-workflow.test.ts` → exit 0, 9 files, 365 passed.
- The first `--ff-only` attempt failed: `main` had moved to `18d30d4fc`, a plan-only `plan(amend)` of T-P6-49's task file. I rebased again (clean). That commit can affect only the plan check: `node scripts/check-plan.mjs` → 0 and `--touches-diff T-P2-159` → 0.
- No Stryker run was started. The live runner units and their state were not touched.
- Next (orchestrator, after the merge): remove the PROTOCOL §14 transition wording named in the 03:20Z entry, as a plan edit that runs `npx vitest run tests/check-plan.test.ts` before and after; restart the runner units; re-queue T-P2-150, T-P2-152 and T-P2-124 (D-20 Consequences).
