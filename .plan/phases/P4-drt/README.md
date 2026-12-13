# P4 — Differential random testing (translation validation)

> **Goal:** for every translated function, the **real TypeScript** (run in Node) and the **generated Lean** (a native oracle built with `lake`) agree on randomly generated inputs, compared through a canonical value encoding that preserves −0, NaN, ±∞, `undefined` vs missing, lone surrogates and object identity. A divergence is a translator bug and blocks the gate. Lean `fail`/`div` results are classified as out-of-model, not as divergences.
>
> **Why:** the front-end, the ownership analysis and the built-in models are home-made and unverified (PRD §57 TCB). DRT is how Cedar validates its Rust engine against its Lean model (21 bugs found; `.research/05`, arXiv 2407.01688), pointed here at the translator itself (ADR-EL-014).

## Entry criteria
T-P2-09 (corpus Lean), T-P1-06/08 (built-ins), T-P0-01 (TSIR).

## Note on T-P4-08
T-P4-08 (nightly CI and the 7-night record) intentionally feeds **T-P7-01** (cutover), not T-P4-EXIT: it needs H-10 and a week of calendar time, which shouldn't hold up P5.
The 7-night record itself moved to **T-P4-16** (filed 2026-12-12 from the T-P4-08 review), which also feeds T-P7-01.
T-P4-16 was split on 2026-12-12: it keeps the runner heartbeat, and the 7-night record moved to **T-P4-19**, which also feeds T-P7-01.
T-P4-20 (filed 2026-12-12 from T-P4-19) makes the runner push `mutation-ledger` after every run, so heartbeats reach CI; T-P4-19 waits on it.

## Exit gate
[KPI-GATES › P4 exit](../../KPI-GATES.md#p4-exit-drt).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P4-01](tasks/T-P4-01-value-encoding.md) | tsl-value/0 canonical value encoding (TS and Lean) | drt | L | normal | T-P0-01, T-P1-06, T-P1-08 |
| [T-P4-02](tasks/T-P4-02-lean-oracle.md) | Lean oracle generation | drt | L | critical-path | T-P4-01, T-P2-09 |
| [T-P4-03](tasks/T-P4-03-arbitraries.md) | Arbitrary deriver: TSIR types → fast-check | drt | L | normal | T-P4-01 |
| [T-P4-04](tasks/T-P4-04-ts-runner.md) | TS runner: call the real module, capture results and post-state | drt | M | normal | T-P4-01 |
| [T-P4-05](tasks/T-P4-05-drt-gate.md) | Comparator, classification, shrinking and the `ts-lean drt` gate | drt | L | critical-path | T-P4-02, T-P4-03, T-P4-04 |
| [T-P4-06](tasks/T-P4-06-test262-subset.md) | Curated test262 subset for the built-in models | drt | M | normal | T-P4-05, T-M0-03 |
| [T-P4-07](tasks/T-P4-07-drt-mutation.md) | DRT harness mutation check (seeded translator bugs) | drt | M | normal | T-P4-05 |
| [T-P4-08](tasks/T-P4-08-nightly-ci.md) | Nightly CI: DRT nightly profile, canaries, 7-day record | drt | M | normal | T-P4-05, T-P0-17, T-P1-11, T-M0-14 |
| [T-P4-16](tasks/T-P4-16-nightly-record.md) | Nightly record: runner heartbeat in the liveness check, then 7 consecutive green nights recorded | drt | M | normal | T-P4-08, T-P2-100 |
| [T-P4-19](tasks/T-P4-19-nightly-seven-green-nights.md) | Nightly record: 7 consecutive green nights recorded in the record page | drt | M | normal | T-P4-16, T-P2-100, T-P2-120, T-P2-136, T-P2-137 (H-16) |
| [T-P4-20](tasks/T-P4-20-mutation-ledger-push.md) | Mutation runner pushes mutation-ledger to origin after every run (heartbeats and attestations reach the nightly liveness check) | drt | S | normal | T-P4-16 |
| [T-P4-21](tasks/T-P4-21-ledger-push-bounded.md) | Bound the runner's mutation-ledger push in time and test its GIT_SSH BatchMode default | drt | S | normal | T-P4-20 |
| [T-P4-22](tasks/T-P4-22-ci-check-green.md) | Make the GitHub `check` workflow green: step 68's budgets on a slower host, and every other cause of the failed runs | drt | M | critical-path | — |
| [T-P4-23](tasks/T-P4-23-scale-bounds-ci-host.md) | The absolute wall-clock bounds of the scale tests fail on the GitHub runner: make them hold on both hosts without hiding a regression | drt | M | critical-path | — |
| [T-P4-24](tasks/T-P4-24-qadi-pin-on-main.md) | Move the qadi pin from the PR-only commit a3ac039a to its squash-merge e0365e0d on qadi's main (same tree) | drt | S | normal | T-P4-22 |
| [T-P4-25](tasks/T-P4-25-phase-b-string-length.md) | The runner's Phase B dies on "Invalid string length" after a 27 h translate Phase A: stream the seed, keep Phase A's result, log the stack | drt | M | critical-path | — |
| [T-P4-17](tasks/T-P4-17-drt-mono-instance-export.md) | A monomorphized function instance: DRT, the oracle test and the source-map verifier use its generic's name | drt | M | normal | — |
| [T-P4-09](tasks/T-P4-09-p409-normative.md) | Normative layer for ADR-EL-014 | drt | S | normal | T-P4-07 |
| [T-P4-EXIT](tasks/T-P4-EXIT-p4-exit.md) | P4 exit: DRT gates, ADR-EL-014 Accepted | drt | S | normal | T-P4-06, T-P4-07, T-P4-09, T-P2-EXIT |
