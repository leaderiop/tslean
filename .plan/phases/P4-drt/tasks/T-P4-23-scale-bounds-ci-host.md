---
id: T-P4-23
title: "The absolute wall-clock bounds of the scale tests fail on the GitHub runner: make them hold on both hosts without hiding a regression"
phase: P4
lane: drt
status: claimed
owner: wf64-impl-T-P4-23
claimed_at: 2026-12-13T06:28:01Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/translate/test/scale-translate.test.ts"
kpis: [TSL-S3]
adrs: []
evidence: []
---

# T-P4-23 — The absolute wall-clock bounds of the scale tests fail on the GitHub runner

## Goal
`packages/front/test/scale-sweep.test.ts` and `packages/translate/test/scale-translate.test.ts` pass on GitHub's `ubuntu-latest` runner as they do on the development machine, and a real regression (a lowering or translation that is no longer linear, or a constant-factor slowdown relative to the same host) still fails on both.

## Why
Filed 2026-12-13 by T-P4-22 (owner wf62-impl-T-P4-22) from its census of every failed `check` run on `main` since CI was enabled (`.reports/tsl/ci/README.md` on that task's branch). These are the only test failures of the vitest phase that the T-P4-22 workflow fixes (full history, the pinned `../qadi` sibling, no mutation testing on CI, the capped log echo) do not remove; until they are fixed the `check` workflow cannot conclude `success`, so T-P4-22 is blocked on this task.

Evidence (vitest phase, ratchet `UNEXPECTED FAILURE` lines; the runner has 4 vCPUs, its 1-minute load stays at 2-4):
- `scale-sweep.test.ts` "10,000 interfaces, each with an object literal of its record, are extracted in time linear in n (and within 20 s)": failed in all 16 runs that reached vitest, `expected 27945 to be less than 20000` (run 48852747329), 30791 (49017470493); 21,285 ms when step 68 re-ran it alone on the runner (49066650385). Its growth-ratio assertion passed every time; only the absolute 20 s bound fails.
- `scale-sweep.test.ts` "20,000 interfaces in one module are extracted within 20 s (a checkpoint is a journal position, not a copy)": failed in 8 of the 16 (e.g. 48771065276, 48891197036, 48970188702, 48977784044); it has only the absolute bound.
- `scale-translate.test.ts` "20,000 locals in one function": failed once, `ratio 8.01` against `MAX_RATIO` 8 (run 49006505177, thread CPU ms, median of 7).
- Watch item, not reproduced: `tests/tsl-census-readonly.test.ts` "a census run succeeds when every directory of the qadi checkout is read-only" failed once (run 47159752346, counts `null`: the census worker opened no module) and passed in the 15 later runs that reached vitest. Re-check it in the first CI run after T-P4-22 lands; diagnose it here only if it recurs.

## Read first
- The comments above both scale-sweep tests (T-CHK-45, T-P2-137: why the 10,000-interface test moved to a growth ratio and kept the 20 s bound only uninstrumented)
- `packages/translate/test/scale-translate.test.ts` `linearIn` (the ratio, its median, `BUDGET_MS`)
- `scripts/check-steps/68-test-time-budget.mjs` (how T-P2-104 separates load from regression; step 68 itself is skipped on CI by the owner decision of 2026-12-13, not this task's concern)
- `.reports/tsl/ci/README.md` (T-P4-22 census)

## Deliverables
- Bounds in both files that hold on the runner and on the development machine, each still failing on the regression it guards (state which one in a comment). For example: the 20,000-interface test gains a growth ratio like the 10,000-interface one (T-P2-137's design), and the absolute bound becomes a bound relative to a calibration measured in the same process, or is kept only where it is host-independent. Do not simply raise a number.
- A planted regression per changed bound (quadratic copy, or a constant-factor slowdown) shown failing, recorded in the handoff.

## Instructions
1. Reproduce the margins: run each test alone and in the full suite locally; read the runner's numbers above.
2. Never drop, skip or weaken a test to get green; never mark one a known failure; a host-speed or CI switch that turns a bound off is not acceptable.
3. Prove green on GitHub: the orchestrator dispatches `check` on the branch (`gh workflow run check.yml --ref <branch>`, the `workflow_dispatch` trigger T-P4-22 adds) when the handoff asks for it; agents never push.

## Acceptance criteria
- [ ] Each changed bound fails on its planted regression locally — `npx vitest run <file> -t "<name>"` with the plant → fails; without → passes
- [ ] 50 solo runs of each changed test pass locally (policy 2026-11-30: targeted `-t`, parallel)
- [ ] The tests pass in a `check` workflow run on GitHub — run id recorded
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A ratio of two short timings is noise (T-P2-137 chose n = 10,000 for that reason); a warm-up run keeps JIT and checker start-up out of the smaller run.
- Stryker's instrumented runs (`globalThis.__stryker__`) slow both sizes alike; keep that case working.

## Out of scope
- The CI workflow, the check profile and step 68 (T-P4-22). Changing what the tests extract or translate.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
