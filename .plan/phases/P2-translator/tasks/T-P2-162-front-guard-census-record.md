---
id: T-P2-162
title: "Front refusal-guard census record at a main commit (100 %) and the kills of its survivors (split from T-P2-155, reviewer F4)"
phase: P2
lane: front
status: blocked
owner: wf94-impl-T-P2-162
claimed_at: 2026-12-16T10:48:18Z
size: M
priority: critical-path
depends_on: [T-P2-155]
human_gate: null
touches:
  - "packages/front/test/mutation-guard-*.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-162 — Front refusal-guard census record and survivor kills

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Decision:** [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) decision 2(b) and Dissent (the 150 machine-h panel trigger); [KPI-GATES](../../../KPI-GATES.md) P2 row 11. Split from [T-P2-155](T-P2-155-front-refusal-guard-census.md) by its reviewer's finding F4 (2026-12-16): T-P2-155's acceptance line 3 and deliverable 4 need main's runner to carry T-P2-155's selector, so they cannot happen before T-P2-155 merges.

## Goal

A published `guard-census` record of `front` on `mutation-ledger`, at a commit of `main` after T-P2-155's merge, shows 100 % of the selected guard mutants R detected or registered equivalent, and step 67's census reader accepts it.

## Why

T-P2-155 delivers the selector, the runner's selector-chosen census job and step 67's reader. The census itself runs only on the runner (D-16 decision 3; PROTOCOL §14), and the runner executes main's code, so the record and the kills of its survivors are a separate step. T-P2-64 and T-P2-EXIT bind the census record at their commit (step 67), so they depend on this task.

## Read first

- T-P2-155's task file and handoff (Deviation 1: the job shape; Deviation 2: the static cost estimate, about 405 sites, 1,439 guard regions, roughly 4,500 guard mutants; the reviewer's 5-site and 20-mutant sample).
- `scripts/mutation-guard-census.mjs` (the selector, `censusVerdict`, `censusProblem`); `scripts/mutation-runner.mjs` (the `guard-census` job kind, `projection` and `targetsProjection`); D-16 Dissent; D-20.

## Deliverables

1. The census job, filed by the orchestrator in a `plan(jobs)` commit on `.plan/mutation-jobs.json` (never by an agent run): `{ "id": "T-P2-162-census-1", "kind": "guard-census", "package": "front", "commit": "<a main commit after T-P2-155's merge>", "requester": "T-P2-162", "stopLine": 150 }` (no `mutants`, no `seed`: the runner selects R at the commit).
2. If the job stops at `projection-above-stop-line` (above about 150 machine-h): stop and report (§10); it returns to a panel per D-16 Dissent (options recorded in T-P2-155's Deviation 2), not sampled.
3. If the published record has survivors: in-process tests in `packages/front/test/mutation-guard-*.test.ts` that kill them (assert the refusal the spec states), each kill verified by hand-applying the mutant and running the targeted vitest file (`mutation -> killing test`), then a new census job at a later main commit; or a reviewed entry in `.plan/mutation-equivalents.json` (D-15 decision 10; counts toward front's 2 % stop; an amendment of touches per §6.3).

## Instructions

1. Do not start Stryker or `mutation-enumerate.mjs` (D-16 decision 3; PROTOCOL §14). Read records with `git show mutation-ledger:jobs/<id>/manifest.json`.
2. Never sample R, never use `ignoreStatic` for the census score, and never use `// Stryker disable`.

## Acceptance criteria

- [ ] a runner census record at a `main` commit after T-P2-155's merge shows 100 % (cite the record dir, commit, |R|, detected, equivalents, report sha256); recorded in the handoff
- [ ] step 67's census reader accepts it at that commit: `node -e` calling `censusProblem(root, <commit>)` from `scripts/mutation-guard-census.mjs` prints null (cite the command)
- [ ] the §9 reviewer re-confirms T-P2-155's 20 sampled mutants and 5 sampled sites against the record's evidence enumeration (each sampled mutant key is in R and in its site's selected list) and cites them
- [ ] each kill is listed as `mutation -> killing test` with the targeted vitest command and result
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A census record covers only its input hash: a front change after its commit needs a new job (step 67 refuses a stale record).
- A registered equivalent needs §9 review and counts toward front's 2 % stop (D-15 decision 10).

## Out of scope

- The selector, the runner job kind and step 67's reader (T-P2-155); the front-core attestation (T-P2-64).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 · wf89-impl-T-P2-155 · created
- Filed from T-P2-155's review finding F4 (wf89-rev-T-P2-155, 2026-12-16): its acceptance line 3 and deliverable 4 move here; T-P2-64 and T-P2-EXIT depend on this task.

### 2026-12-16 orchestrator: blocked on the guard-census job (main)
- Mirrors branch commit 2b2bbd637: blocked until runner job T-P2-162-census-1 (guard-census, front, at df10a00009d4, stop line 150) publishes or stops at projection-above-stop-line; then Deliverable 2 (D-16 Dissent panel if above the line).
