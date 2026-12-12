---
id: T-P2-137
title: "The 10,000-interface scale-sweep test holds its linearity bound in front's instrumented mutation dry run"
phase: P2
lane: process
status: in-progress
owner: wf51-impl-T-P2-137
claimed_at: "2026-12-12T11:19:36Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/scale-sweep.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-137 — The scale-sweep time bound holds under instrumentation

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 2 and 5 (the dry run must be green), Decision 13 (never drop or weaken a test). Filed by wf50-impl-T-P2-120 (PROTOCOL §6 step 5) from T-P2-120's classification (2026-12-12).

## Goal

`size: a wide module is a result (T-CHK-16) > 10,000 interfaces, each with an object literal of its record, are extracted within 20 s` (`packages/front/test/scale-sweep.test.ts`) passes in front's instrumented Stryker dry run (`TSL_STRYKER_PACKAGE=front`, the committed config) as well as in `npx vitest run packages/front`, and still fails on the regression it guards: a lowering that is not linear in the declarations of a module (a per-literal walk of every declaration, a checkpoint that copies the mapper's tables).

## Why

It is the one test of front's 45 dry-run failures that does not read front's own source text (T-P2-120's classification), so it may not be skipped. Its assertions on counts, type errors and the flow walk tell mutants apart; only the wall-clock bound fails under instrumentation. Evidence (T-P2-120, `main` 05cc9af3, 2026-12-12): in the instrumented dry run (per-test coverage, 4 workers, 1-min load 7 to 16) it took **21,592 ms** against the 20,000 ms bound; uninstrumented, alone, at load 8.2, the same test took about 7.4 s. It failed the same way in T-P2-102's and T-P2-64's dry runs. A failing test in the dry run stops front's whole mutation run; in a mutant run it would count every covered mutant as killed (a false kill). T-P2-120 is blocked on this task.

## Instructions

1. Measure first: the test's time uninstrumented and in the instrumented sandbox (one front dry run, `disableBail`, under the §14 load guard and Stryker cap), and the time of the regression it guards (revert the index lookup it names, or plant an N×N walk) at 10,000 and at a smaller n.
2. Replace the absolute bound by one that separates linear from the guarded regression in both settings, from those measurements: for example a ratio of the time at n and at n/4 in the same process (linear ≈ 4, quadratic ≈ 16), with the absolute bound kept for the uninstrumented run. Never raise the bound only for the mutation run.
3. Keep the count, type-error and flow assertions unchanged.

## Acceptance criteria

- [ ] the measurement table (setting, n, ms) is in the handoff, including the planted regression
- [ ] the planted regression fails the new bound uninstrumented and instrumented (mutation → killing test)
- [ ] `npx vitest run packages/front/test/scale-sweep.test.ts` green, run 20 times (`-t` targeted, policy 2026-11-30)
- [ ] the test passes in one front instrumented dry run (`TSL_STRYKER_SKIP_FILE` may carry T-P2-120's 44 source-text names until T-P2-120 lands)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Do not add this test to `stryker.config.skip.json`: it is not a source-text test (D-15 Decision 13).
- A ratio of two small timings is noisy under load: size n so that each run takes seconds, and say how you chose it.

## Out of scope

- The skip list (T-P2-120); the cost of front's static mutants (T-P2-121).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf50-impl-T-P2-120 · created
- Filed from T-P2-120's dry run: the only non-source-text failure of front's 45. T-P2-120 depends on this task.
