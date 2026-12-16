---
id: T-P2-155
title: "Front refusal-guard mutation census: every mutant that removes, inverts or empties a TSL-E emission guard in front is detected or registered equivalent (100 %, KPI-GATES P2 row 11, D-16)"
phase: P2
lane: front
status: in-progress
owner: wf89-impl-T-P2-155
claimed_at: "2026-12-16T02:45Z"
size: M
priority: critical-path
depends_on: [T-P2-94, T-P2-96, T-P2-109, T-P2-154, T-P2-156]
human_gate: null
touches:
  - "scripts/mutation-guard-census.mjs"
  - "scripts/mutation-runner.mjs"
  - "scripts/mutation-policy.mjs"
  - "tests/mutation-guard-census.test.ts"
  - "tests/mutation-gate.test.ts"
  - "tests/mutation-runner.test.ts"
  - "tests/fixtures/mutation-guard-census/**"
  - "packages/front/test/mutation-guard-*.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-155 — Front refusal-guard mutation census

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Decision:** [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) decision 2(b); [KPI-GATES](../../../KPI-GATES.md) P2 row 11 (hard, at P2 exit and every later exit and release). **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

A committed AST selector picks, from the T-P2-94 enumeration of **every** `packages/front/src` file, each mutant that removes, inverts or empties a condition or block controlling a TSL-E diagnostic emission (following a called predicate's returns one level deep). A runner **guard-census** job (T-P2-156) executes that set R through the seeded re-run primitive at full scope at a commit and publishes a census record on `mutation-ledger`; step 67 reads the record at the exit commit and requires 100 % of R detected or listed in `.plan/mutation-equivalents.json`.

## Why

D-16 makes front-rest (lowering, types, tsapi and the rest) advisory. Its one place where a silent acceptance could hide is an admission guard: a mutant that drops a refusal makes the translator accept code it should refuse. The census covers those guards in every front file at 100 %, which is stronger for them than an aggregate ≥ 80 that tolerates 20 % survivors. The census does not cover analysis-internal mutants; those stay under the front-core attestation (D-16, the T-P2-132 fixpoint survivors).

## Read first

- D-16 decision 2 and Dissent (the census cost estimate and its 150 machine-h panel trigger).
- `scripts/mutation-enumerate.mjs` (T-P2-94: mutant keys, locations, mutators); `scripts/mutation-ledger.mjs` (the seeded primitive, D-15 decision 4); the runner job spool (T-P2-156); `scripts/mutation-policy.mjs` (the census hook T-P2-154 left).
- `packages/front/src/diagnostics.ts` and the TSL-E emission sites (`grep -rn "TSL-E" packages/front/src`); spec 008 (TSL diagnostics).

## Deliverables

1. `scripts/mutation-guard-census.mjs`: the selector over an enumeration (TypeScript AST at the enumerated commit): a TSL-E emission site is a call that emits a TSL-E diagnostic; its guards are the enclosing conditions and blocks that control reaching it, plus the return expressions of a predicate it calls, one level deep. Selected mutants: those that remove, invert or empty such a condition or block. Output: the set R (mutant keys) and, per TSL-E site, its selected mutants; a site with zero selected mutants is a census failure.
2. The runner `guard-census` job kind (on T-P2-156's spool), publishing a census record (commit, input hash, |R|, detected, registered equivalents, survivors by key, per-site table, report sha256).
3. Step 67 reads the census record at the exit commit (the hook from T-P2-154): 100 % or fail.
4. Moved to [T-P2-162](T-P2-162-front-guard-census-record.md) (reviewer F4, 2026-12-16): the kills of the first census's survivors (they need main's runner to carry this task's selector).

## Instructions

1. Tests of the selector first, on small fixture sources (`tests/fixtures/mutation-guard-census/`): a guarded emission, an `else` emission, an early-return guard, a predicate called one level deep, a site with no guard (failure). Never run Stryker in tests or in this session.
2. Before the first full census, have the runner project its cost (survey projection); if it projects above about **150 machine-h**, stop and report (§10): it returns to a panel rather than being sampled (D-16 Dissent).
3. The census runs only on the runner (D-16 decision 3; PROTOCOL §14).

## Acceptance criteria

- [ ] selector tests pass on the fixtures above — `npx vitest run tests/mutation-guard-census.test.ts`
- [ ] a planted test deletion that leaves a guard untested makes the census fail (fixture-level test, no Stryker)
- Moved to [T-P2-162](T-P2-162-front-guard-census-record.md) (reviewer F4, 2026-12-16): a runner census record at a `main` commit after the merge showing 100 %, and the re-confirmation of the line-4 sample against its evidence.
- [ ] the §9 reviewer samples 20 selected mutants and 5 TSL-E sites and confirms each selection by reading the source (cite them)
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's, or the merge train §9.1)

## Pitfalls

- A registered equivalent needs §9 review and counts toward front's 2 % stop (D-15 decision 10).
- Do not sample R and do not use `ignoreStatic` for the census score.
- `// Stryker disable` stays forbidden.

## Out of scope

- front-core's ≥ 80 attestation (T-P2-64); the job spool itself (T-P2-156); the scope file (T-P2-154).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 · orchestrator · created
- 2026-12-14 orchestrator: filed (D-16).

### 2026-12-16 · orchestrator (plan-editor-d20) · note (D-20; no change to scope or acceptance)
- [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) (owner-delegated agent panel, 2026-12-16) rejected panelist 3's census-only binding at exits. Its **polarity-register** idea (registering, per guard mutant, which polarity of the guarded condition the census must see detected) is recorded here as a **possible later extension only, not adopted**: this task's selection, its 100 % bar and its acceptance are unchanged.

### 2026-12-16 · wf89-impl-T-P2-155 · plan amendment on main (status unchanged)
- Reviewer F4 split: acceptance line 3 and deliverable 4 moved to [T-P2-162](T-P2-162-front-guard-census-record.md) (filed in this plan commit); T-P2-64 and T-P2-EXIT depend on T-P2-162.
