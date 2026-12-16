---
id: T-P2-161
title: "Killer-first vitest sequencer for mutation runs only (D-20, optional lever): cheapest and smallest test files first, admitted only on identical mutant statuses; dropped, not forced, if order dependence breaks identity"
phase: P2
lane: process
status: claimed
owner: wf89-impl-T-P2-161
claimed_at: "2026-12-16T02:45:51Z"
size: S
priority: normal
depends_on: [T-P2-159]
human_gate: null
touches:
  - "stryker.config.vitest.mjs"
  - "tests/mutation-killer-first-sequencer*.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-161 — Killer-first vitest sequencer for mutation runs

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) decision 4 (optional lever, after T-P2-159); same gate as T-P2-160: [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) decision 13's identical-status pattern. **If `isolate: false` order dependence breaks status identity, this task is dropped, not forced.**

## Goal

In a mutation run only (never in `pnpm check` or a normal vitest run), the vitest sequencer orders test files so that the files most likely to kill a mutant cheaply run first (cheapest and smallest files first), so bail stops each killed mutant sooner, with every mutant status unchanged.

## Why

D-20 facts: in T-P2-151's report killed mutants ran a median of 3 tests (p90 22) against a median coverage of 92; bail makes killed mutants cheap, so ordering cheap killers first cuts the killed-mutant share of cost further. Judge's estimate: with calibration and T-P2-160, the remaining 7 area surveys go from about 200 to 280 down to about 125 to 220 worker-h.

## Read first

- D-20 decisions 4 and 5, Open risks; D-15 decision 13; T-P2-103's handoff (identical-status comparison).
- `stryker.config.vitest.mjs` (`isolate`, the per-package run config); vitest's `sequence.sequencer` option.
- `mutation-ledger:jobs/T-P2-151-survey-1/manifest.json` (commit `ee7bf9f12c9fe00a14972d0885e8a93b694cd277`, report sha256 `e924ab14a8be939c43b0c3efbc16f349676ea936700251d1096faff8c96d5c65`).

## Deliverables

1. A sequencer active only in the mutation-run config of `stryker.config.vitest.mjs`, ordering files by a committed, deterministic key (for example measured file time from the dry run, then size, then path).
2. Tests in `tests/mutation-killer-first-sequencer*.test.ts`: the order is deterministic; the sequencer is absent from the normal vitest config.
3. The equivalence evidence in the handoff.

## Instructions

1. Build an equivalence commit E = `ee7bf9f12c9f` plus only this task's config diff. Ask the orchestrator for a runner survey job at E with T-P2-151's scope (`packages/front/src/trust.ts`, `packages/front/src/lower/visited-set.ts`), stop line about 15 machine-h. No agent starts Stryker.
2. Compare with report `e924ab14…` mutant by mutant. A single status difference: do not tune the order to pass; record the differing mutants and the order-dependent tests they expose in the handoff, and set the task `dropped` (D-20 decision 4). Order-dependent tests found this way are filed as separate test-hygiene tasks (§6 step 5).
3. Cite the job's measured worker-h against T-P2-151's 10.4 worker-h.

## Acceptance criteria

- [ ] the runner equivalence job at E reports statuses identical to report `e924ab14a8be…` for all 610 mutants (cite the job id, E, the report sha256, the comparison command and result), or the task is `dropped` with the differing mutants recorded
- [ ] the job's measured worker-h is cited against 10.4 (no threshold: the gate is identity)
- [ ] `npx vitest run tests/mutation-killer-first-sequencer*.test.ts` green; the normal vitest config is unchanged (`git diff main...HEAD -- vitest.config.ts` empty)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Under `isolate: false` a file order change can expose order-dependent tests (D-20 Open risks); identity is the only admission criterion.
- Do not change which tests run, the threshold, `timeoutMS` or `timeoutFactor` (D-20 Rejected).

## Out of scope

- Excluding heavy or integration test files (rejected by D-20); the runner (T-P2-159); the front harness (T-P2-160).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 · plan-editor-d20 · created
- Filed from [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) decision 4 (owner-delegated agent panel, 2026-12-16): optional, after T-P2-159.
