---
id: D-20
title: "Front-core mutation cost: calibrate the runner's cost model, add an in-run budget, raise runner throughput, cut per-test cost under identical statuses, and accept areas by hand-verified kills; D-15 and D-16 score rules unchanged"
status: decided
decided_by: "owner-delegated agent panel, 2026-12-16: 3 proposers and a judge, under the owner's standing instructions (\"decide by agent panel\", \"go with recommendation\"); open to the human owner's veto"
date: 2026-12-16
epics: []
adrs: []
reopens: ["D-16 'Cost after the change' (cost figures replaced by the calibrated ones below)", "D-16 decision 3 (fixed split of the §14 cap of 2 into 1 attestation slot and 1 job slot: a job may borrow the attestation slot while no attestation is queued)", "D-16 Transition (area acceptance: one added acceptance path, hand-verified kill accounting at H1)", "PROTOCOL §14 (agent guidance while a front-core job backs off; runner concurrency; slot borrowing)"]
human_gate: null
---

# D-20 — Get the front-core gate down to days by measurement and engineering only; the D-15 and D-16 score rules stay exactly as they are

> Amends [D-16](D-16-mutation-gate-scope.md) ("Cost after the change", decision 3's fixed slot split, the Transition's area acceptance) and PROTOCOL §14 (agent guidance, runner concurrency, slot borrowing). Reopens nothing in [D-15](D-15-mutation-ledger.md); it records that T-P2-160 and T-P2-161 are admitted only under D-15 decision 13's identical-status pattern. The runner code changes through [T-P2-159](../../.plan/phases/P2-translator/tasks/T-P2-159-mutation-runner-cost-calibration.md) (critical path, solo merge); until it lands the runner keeps `SURVEY_COST_FACTOR = 2`, the fixed slot split and the concurrency of 4, and nothing in decisions 1 and 2 is described as in force in the runner.

## Question

After D-16 the front-core area surveys still do not run: the runner refused T-P2-124, T-P2-135, T-P2-150 and T-P2-152 as `projection-above-stop-line`, and the remaining 7 area surveys project about 2,440 machine-h (about 51 days) before the first front-core attestation. How can the front-core gate be met in days, without weakening any D-15 or D-16 score rule (strict full denominator, threshold 80, Phases A/B/C, front-core binding at every coalesced exit, no sampling, no dropped tests, no further re-scoping)?

## Facts (2026-12-16, read-only checks by the judge)

| Fact | Source |
|---|---|
| T-P2-151's survey (`T-P2-151-survey-1`, commit `ee7bf9f12c9f`, scope `trust.ts` + `lower/visited-set.ts`): factor 2, `netTimeMs` 140,714,164 (39.1 h), projection 78.17 machine-h, concurrency 2; 610 mutants: 542 Killed, 62 Survived, 6 Timeout (5 hit-limit, 1 time-based); strict 89.67; report sha256 `e924ab14a8be939c43b0c3efbc16f349676ea936700251d1096faff8c96d5c65`. | `mutation-ledger:jobs/T-P2-151-survey-1/manifest.json` |
| The 151 run started at 15:51:30Z and published at 21:02:59Z: 5.19 h wall × concurrency 2 = 10.4 worker-h. The measured k (worker-h ÷ netTime-h) is **0.27**; the factor of 2 overstates the cost about **7.5×**. | runner `jobs.log` |
| In the 151 report killed mutants ran a median of 3 tests (p90 22) against a median coverage of 92: bail makes killed mutants cheap, survivors carry the cost. | 151 report |
| Refused manifests (netTime): T-P2-124 364.1 h (2,105 mutants, stop line 641), T-P2-135 122.9 h (stop 130), T-P2-152 167.4 h (stop 230), T-P2-150 69.3 h (stop 100). Each refusal is an artefact of the factor of 2: even at a pessimistic k of 0.6 each fits its existing stop line. | runner manifests |
| T-P2-124's netTime went from 234.7 h (2026-12-13) to 364.1 h on clock noise alone (enumerations taken under load). | T-P2-124 handoff; runner manifest |
| After calibration the bottleneck is load: on 2026-12-15 the job slot backed off at 1-minute load 28 to 70 for hours. `concurrencyFor` already exists, with `MAX_CONCURRENCY = 4`. | `jobs.log`; `scripts/mutation-runner.mjs` |
| T-P2-102's killed-to-survivor cost ratio is 0.149; the model below predicts 9.66 mutant-h for 151 against 9.57 measured. | T-P2-102; judge's fit |

## Decision

Adopted: panelist 1's plan, with two parts from panelist 2 (area acceptance by hand-verified kills; the `isInputPath` closure as a deferred follow-up). Panelist 3's move of the ≥ 80 aggregate from exits to releases is rejected.

1. **Runner calibration** ([T-P2-159](../../.plan/phases/P2-translator/tasks/T-P2-159-mutation-runner-cost-calibration.md), critical path).
   - Replace `SURVEY_COST_FACTOR = 2` with a measured model: cost = netTime × (0.155 + 0.665 σ), with σ = 0.3 for admission (k ≈ 0.355).
   - When a k ≥ 0.45 is observed, the floor becomes the maximum observed k × 1.25 until at least 3 surveys are measured, then their p90.
   - Every job manifest records `measured {wallMs, concurrencySamples, workerH, k}`.
   - A hard in-run budget: when elapsed worker-h reach the stop line, the run stops and publishes `aborted-over-budget` (or pauses, resumable at an identical input hash under D-15 decision 7). No pre-run projection alone decides admission any more.
2. **Throughput** (part of T-P2-159).
   - Run concurrency up to 4 at a 1-minute load ≤ 12 (as now), and up to 6 at load ≤ 6.
   - A spool job may use the attestation slot while no attestation is queued. The §14 cap of 2 runs and the load-24 guard are unchanged.
   - **Orchestrator rule** (PROTOCOL §14, in force from this record's plan commit): while a front-core job is backing off for load, the orchestrator starts no new agent beyond 12 concurrent, and keeps one agent-quiet nightly window for the runner. The 16-agent maximum stays the ceiling.
3. **Per-test cost** ([T-P2-160](../../.plan/phases/P2-translator/tasks/T-P2-160-front-harness-per-test-cost.md), front-rest src).
   - `packages/front/src/project.ts`: filter default-library file names before `getSourceFile`, with a set-equality assertion.
   - `packages/front/src/tsapi.ts`: reuse one tsgo API session per worker for `withApi`.
   - Admitted only under the D-15 decision 13 pattern: identical mutant statuses for the T-P2-151 scope at `ee7bf9f12c9f` + the patch against report `e924ab14…` (about 6 to 10 worker-h), byte-equal TSIR goldens, and the determinism check. A single status difference blocks the change.
   - It merges before the front-core attestation (T-P2-64 depends on it). It makes in-flight surveys non-comparable only as progress evidence, which they already are.
4. **Killer-first vitest sequencer**, mutation run only ([T-P2-161](../../.plan/phases/P2-translator/tasks/T-P2-161-mutation-killer-first-sequencer.md), optional lever, after T-P2-159): same gate as T-P2-160. If `isolate: false` order dependence breaks status identity, the task is dropped, not forced.
5. **Area acceptance by hand-verified kills** (panelist 2), an added acceptance path for the front-core area tasks (T-P2-124, T-P2-134, T-P2-135, T-P2-146, T-P2-150, T-P2-151, T-P2-152, T-P2-153).
   - After one cold survey at head H0, an area is accepted at H1 when `packages/*/src` and `stryker.config.*` at H1 are byte-equal to H0, every existing test file is byte-equal, and test files (and their fixtures) were only added.
   - Score = (H0 detected + H0 undetected mutants each killed by a hand-applied mutant at H1, cited in the §7 format `mutation -> killing test` with its mutant key) ÷ the H0 denominator. The denominator is fixed at H0; each mutant counts once.
   - It is labelled **progress evidence**, which D-15 decision 1 already makes every area result. It removes the expected second cold survey per area.
   - The binding claim stays the cold front-core attestation at C (T-P2-64). A shortfall there follows step 67 rule (a).
6. **Rejected** (reasons below).
7. **Deferred** to later panels, each after an experiment at one commit: cross-commit status reuse for re-attestations; narrowing `isInputPath` to a proven input closure.

### Invariants kept

- D-15 and D-16 score rules unchanged: strict full denominator, threshold **80**, Phases A, B and C, front-core binding at every coalesced exit, the 100 % refusal-guard census, tsir and translate unchanged, no sampling, no `ignoreStatic` as a score, no dropped or weakened tests, no further re-scoping by cost, no mutation on CI (owner, 2026-12-13).
- PROTOCOL §14: the cap of **2** Stryker runs, the load-**24** guard, only the runner starts Stryker-class processes, 16 agents as the ceiling.
- The H-16 frozen-input exit procedure and D-16 exit coalescing.
- PRD.md is not edited.

## Rejected

- **Sampling** (D-16 invariant): at n ≈ 400 the 95 % interval is about ±3.9 pp, which cannot certify a result near 80.
- **Excluding heavy or integration test files**: worth about 10 % of cost; under bail `killedBy` cannot prove that a file adds no kills, and the change needs a D-15 amendment.
- **Lowering `timeoutMS` or `timeoutFactor`**: risks inflating the score.
- **Stryker incremental mode across src changes**: D-15 showed stale kills.
- **Further re-scoping by cost**: `lower/module-init.ts`, `lower/call-flows.ts` and `lower/receiver-mutation.ts` meet the D-16 core criterion.
- **Panelist 3's census-only binding at exits** (the ≥ 80 aggregate moved from exits to releases): a near-reversal of D-16's rejected "front fully advisory" option, unnecessary once cost is calibrated. Its polarity-register idea goes to T-P2-155 as a possible later extension only, not adopted.

## Dissent

Panelist 3 argued that the front-core aggregate should bind only releases, with exits bound by the refusal-guard census alone, and proposed a polarity register for guard mutants. The judge rejects the binding change on D-16's merits (analysis-internal regressions are guarded by neither DRT nor the census) and because the cost premise behind it is shown to be about 7.5× overstated. The polarity-register idea is noted on T-P2-155 as a possible extension.

## Expected cost (replaces D-16 "Cost after the change")

Engineering: T-P2-159 about 1 day; T-P2-160 1 to 2 days plus one equivalence run of 6 to 10 worker-h; T-P2-161 about 0.5 day plus one equivalence run of 6 to 10 worker-h.

Remaining 7 area surveys (netTime about 1,220 h: T-P2-124 364, T-P2-152 167, T-P2-135 123, T-P2-150 69, plus T-P2-146, T-P2-134 and T-P2-153 at about 128, 221 and 147 h bounds):

| Levers applied | Worker-h | Wall time |
|---|---|---|
| Calibration alone (σ 0.14 to 0.3) | about 300 to 430 | 6 to 9 days at concurrency 2; 3 to 4.5 days at concurrency 4 |
| Plus the tsgo harness (×0.65, to be re-measured) | about 200 to 280 | — |
| Plus the sequencer | about 125 to 220 | 1.3 to 2.3 days at concurrency 4 in quiet windows |

Hand-verified area acceptance removes the second survey per area, which would otherwise roughly double these figures.

Front-core attestation per coalesced exit set (netTime about 1,520 h, σ about 0.10 after kill work): about 340 worker-h calibrated, about 120 to 200 with both levers; 1.3 to 4 wall days depending on concurrency. D-16 coalescing gives about 3 exit sets.

Whole path to the first front-core attestation: about 1 to 2 weeks at today's load and concurrency 2, or about 4 to 7 days with the levers and load headroom. The uncalibrated runner projects about 2,440 machine-h, around 51 days, for the surveys alone.

## Soundness

- **Calibration and the in-run budget are score-neutral.** They change only whether and how long a run proceeds, never a mutant status, the numerator or the denominator. The runner's own comment calls the projection "a projection, never a measurement". The model is fitted on a published cold run (151: 9.66 predicted against 9.57 measured mutant-h, consistent with T-P2-102's killed-to-survivor cost ratio of 0.149), and the hard budget bounds any model error with actual worker-h.
- **Concurrency is score-neutral.** Under D-15 decision 9 a time-based Timeout counts only after re-confirmation at load ≤ 24 with `timeoutFactor` ×2. The cap of 2 and the load-24 guard are unchanged.
- **The tsgo harness and the sequencer cannot change what is measured undetected.** They change neither which tests run nor what the tests assert, and each is admitted only on identical statuses over 610 mutants at one commit against a published report (D-15 decision 13, T-P2-103 precedent), plus byte-equal goldens and the determinism check.
- **Hand-verified area acceptance cannot raise a binding score.** Old kills persist because src and old tests are byte-identical; each new kill is individually verified; the denominator is fixed; area results are progress-only (D-15 decision 1); the cold attestation at C, the only binding claim, catches any `isolate: false` leakage.

## Consequences for the plan

- **New tasks:** T-P2-159 (runner calibration, in-run budget, throughput; critical path; §7 exception (a), solo merge), T-P2-160 (per-test cost; identical-status gate; before the front-core attestation), T-P2-161 (optional killer-first sequencer; after T-P2-159). T-P2-64 gains `depends_on` T-P2-159 and T-P2-160 (binding unchanged).
- **PROTOCOL §14** amended in this record's plan commit: the orchestrator agent rule (in force now), and the concurrency and slot-borrowing rules (in force with T-P2-159's merge; T-P2-159 removes the transition wording).
- **Claimed area tasks** (T-P2-124, T-P2-134, T-P2-135, T-P2-146, T-P2-150, T-P2-151, T-P2-152, T-P2-153): a plan-amendment handoff entry with the amended acceptance text (decision 5); owner, status and touches unchanged. Pre-run: write tests for the enumeration's NoCoverage mutants (T-P2-124: 215, T-P2-135: 17). The amendment reaches each running task through its next spawned agent or a release and re-claim, never SendMessage.
- **T-P2-155:** a handoff note on panelist 3's polarity register (possible extension, not adopted). **T-P2-64 and T-P2-EXIT:** no change in binding; cost estimates updated to the calibrated figures (handoff notes).
- **Spool** (`.plan/mutation-jobs.json`): withdraw nothing. `T-P2-135-survey-2` (stop 260) and the queued T-P2-146, T-P2-134 and T-P2-153 surveys run as further calibration points. After T-P2-159 lands, the orchestrator re-queues T-P2-150, T-P2-152 and T-P2-124 under their existing stop lines, cheapest first (150, 152, 124), and re-enumerates T-P2-124 in a low-load window.

## Open risks

| Risk | Mitigation |
|---|---|
| The model rests on one measured cold run (151, strict 89.7, σ 0.14). Low-score areas (T-P2-124, 10.2 % NoCoverage) have a higher k. | σ 0.3 for admission, the observed-k floor, the hard in-run budget, re-fitting after every survey. |
| netTime is a clock reading taken under load (T-P2-124 moved 55 % between two enumerations). | Re-enumerate at low load; the in-run budget bounds the error. |
| Load is the binding constraint; without the agent cap and quiet window, concurrency drops to 1 or 2 and wall times double. This conflicts with the run-waves-continuously preference. | PROTOCOL §14 orchestrator rule (12 agents while a front-core job backs off; one nightly quiet window). |
| T-P2-160 is src code: tsgo session reuse could change output order through checker id assignment, or leak state between mutant runs in a reused worker; the ×0.65 gain is an estimate. | Identical-status, golden and determinism gates; re-measured tsgo-bench. |
| The sequencer under `isolate: false` may expose order-dependent tests. | The identity gate; T-P2-161 is dropped, not forced. |
| Hand-verified area acceptance can mark an area done that falls short at the cold attestation through `isolate: false` leakage. | Step 67 rule (a), at the cost of rework near an exit. |
| Front-core attestations stay about 120 to 340 worker-h per exit set; if exits fail to coalesce, the cost multiplies and H-16 (dedicated capacity) may return. | D-16 exit coalescing. |

## Verification

- T-P2-159's tests pin the cost model, the observed-k floor, the `measured` manifest fields, `aborted-over-budget`, `concurrencyFor` at loads 0, 6, 6.5, 12 and 24, and slot borrowing (sum of runs never above 2).
- T-P2-160 and T-P2-161: a runner equivalence job of the T-P2-151 scope at `ee7bf9f12c9f` + the patch whose 610 statuses equal report `e924ab14…` mutant by mutant.
- The first area accepted by decision 5 cites H0's report sha256, the H0..H1 byte-equality commands, and each kill in the §7 format.
