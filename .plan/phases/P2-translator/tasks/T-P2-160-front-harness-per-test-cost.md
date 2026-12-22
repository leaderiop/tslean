---
id: T-P2-160
title: "Front per-test cost (D-20): filter default-library file names before getSourceFile in project.ts and reuse one tsgo API session per worker in tsapi.ts, admitted only on identical mutant statuses (D-15 decision 13)"
phase: P2
lane: front
status: blocked
owner: wf90-impl-T-P2-160
claimed_at: 2026-12-16T05:24:15Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/front-per-test-cost*.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-160 — Front per-test cost: default-library filter and tsgo session reuse

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Decision:** [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) decision 3; admitted only under [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) decision 13's pattern (identical mutant statuses at one commit, T-P2-103 precedent). Both files are front-rest (D-16 decision 2c). **It must merge before the front-core attestation** (T-P2-64 depends on it).

## Goal

Every front test that opens a project costs less, with no observable change: the same TSIR, the same diagnostics, and the same mutant status for every mutant of a published survey.

## Why

D-20 expected cost: the front-core area surveys and attestations are dominated by whole-extraction tests that cover nearly every mutant (T-P2-124: median 259 covering tests per mutant). Two per-test costs are removable: `createProject` (`packages/front/src/project.ts`, about lines 395 to 401) calls `program.getSourceFile` on every name of `getSourceFileNames()`, the default-library files included, only to filter them out; and `withApi` (`packages/front/src/tsapi.ts`) starts a fresh tsgo API session per call. The judge estimates ×0.65 on survey cost, to be re-measured.

## Read first

- D-20 decisions 3 and 5, Soundness, Open risks; D-15 decision 13; T-P2-103's handoff (the identical-status comparison it ran).
- `packages/front/src/project.ts` (`createProject`, the `sourceFiles` filter), `packages/front/src/tsapi.ts` (`withApi`, `ApiSession`, the module comment on what is exported).
- `.reports/tsl/mutation-cost/README.md` and `.reports/tsl/mutation-cost/method/tsgo-bench.mjs` (the per-test cost method).
- `mutation-ledger:jobs/T-P2-151-survey-1/manifest.json` (commit `ee7bf9f12c9fe00a14972d0885e8a93b694cd277`, report sha256 `e924ab14a8be939c43b0c3efbc16f349676ea936700251d1096faff8c96d5c65`, 610 mutants).

## Deliverables

1. `project.ts`: default-library file names are filtered out before `getSourceFile` is called; an assertion checks that the kept set equals the set the old filter kept (set equality, refusing with an internal error otherwise).
2. `tsapi.ts`: one tsgo API session per worker process is reused across `withApi` calls; each call still gets a fresh project, and nothing from one call's project is visible in the next.
3. Tests in `packages/front/test/front-per-test-cost*.test.ts`: the set-equality assertion fires on a planted mismatch; two consecutive `withApi` calls on different projects give the same results as two fresh sessions; session reuse survives a call that throws.
4. The equivalence evidence in the handoff (acceptance below) and the re-measured tsgo-bench figures.

## Instructions

1. Build an equivalence commit E = `ee7bf9f12c9f` plus only this task's src diff (a branch from `ee7bf9f12c9f`, the patch cherry-picked). Ask the orchestrator for a runner survey job at E with T-P2-151's scope (`packages/front/src/trust.ts`, `packages/front/src/lower/visited-set.ts`), stop line about 15 machine-h once T-P2-159 has landed, or about 85 machine-h under the old `SURVEY_COST_FACTOR = 2` (T-P2-151's projection was 78.2; its real cost was 10.4 worker-h). No agent starts Stryker (D-16 decision 3).
2. Compare the job's report with report `e924ab14…` mutant by mutant (key, status, and for Killed the `killedBy` set is reported but not required to match). A single status difference blocks the change: report it and stop (§10).
3. At the rebased branch head: TSIR goldens byte-equal (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 72-tsir-goldens`), determinism (`--step 71-tsir-determinism`), `npx vitest run packages/front`.
4. Re-measure with `.reports/tsl/mutation-cost/method/tsgo-bench.mjs` (before and after, same load band) and cite the ratio.

## Acceptance criteria

- [ ] the runner equivalence job at E (T-P2-151 scope) reports statuses identical to report `e924ab14a8be…` for all 610 mutants; cite the job id, E, the report sha256 and the comparison command and result
- [ ] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 72-tsir-goldens` and `--step 71-tsir-determinism` exit 0 at the head
- [ ] `npx vitest run packages/front` green, including `packages/front/test/front-per-test-cost*.test.ts`
- [ ] implementer mutations: removing the set-equality assertion and the per-call project reset each fail a test (`mutation -> killing test`)
- [ ] tsgo-bench re-measured before and after; the ratio is cited (no threshold: the gate is identity, not speed)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- tsgo session reuse can change output order through checker id assignment, or leak state between mutant runs in a reused worker (D-20 Open risks); only the identity, golden and determinism gates catch it.
- `packages/front/src/tsapi.ts` is held by T-P6-15 (claimed) at filing: this task is eligible only once no active task holds it (§3 rule 4).
- It makes in-flight surveys non-comparable only as progress evidence, which they already are (D-20 decision 3).
- Do not change which tests run or what they assert; do not touch `stryker.config.*`.

## Out of scope

- The runner (T-P2-159); the sequencer (T-P2-161); any other harness caching (T-P2-106 was dropped on TypeScript 7).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 · plan-editor-d20 · created
- Filed from [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) decision 3 (owner-delegated agent panel, 2026-12-16).
- No `depends_on` on T-P2-159, so the code can proceed in parallel; instruction 1 gives the equivalence job's stop line under either cost model.

### 2026-12-22 · orchestrator · claimed -> blocked (owner kept)
- `main` catches up with the branch (56ff88c4b), which has been `blocked` since its handoff: the code is done and the task waits only for the runner equivalence job `T-P2-160-equiv-1`, deferred by D-21.
- Unblocking condition: the mutation runner restarts and that job publishes on `mutation-ledger`. On resume, rebase onto `main`; T-P6-65 may have changed `packages/front/src/tsapi.ts` meanwhile.
