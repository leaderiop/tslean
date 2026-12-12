---
id: T-P2-137
title: "The 10,000-interface scale-sweep test holds its linearity bound in front's instrumented mutation dry run"
phase: P2
lane: process
status: done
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

- [x] the measurement table (setting, n, ms) is in the handoff, including the planted regression
- [x] the planted regression fails the new bound uninstrumented and instrumented (mutation → killing test)
- [x] `npx vitest run packages/front/test/scale-sweep.test.ts` green, run 20 times (`-t` targeted, policy 2026-11-30)
- [x] the test passes in one front instrumented dry run (`TSL_STRYKER_SKIP_FILE` may carry T-P2-120's 44 source-text names until T-P2-120 lands)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Do not add this test to `stryker.config.skip.json`: it is not a source-text test (D-15 Decision 13).
- A ratio of two small timings is noisy under load: size n so that each run takes seconds, and say how you chose it.

## Out of scope

- The skip list (T-P2-120); the cost of front's static mutants (T-P2-121).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf50-impl-T-P2-120 · created
- Filed from T-P2-120's dry run: the only non-source-text failure of front's 45. T-P2-120 depends on this task.

### 2026-12-12T13:25Z · wf51-impl-T-P2-137 · in-progress → review
- Did: `packages/front/test/scale-sweep.test.ts`, the 10,000-literal case only. The bound is now a growth ratio measured in the same process: a warm-up run at n/16 (625), then n/4 (2,500), then n (10,000). `full / quarter < LINEAR_GROWTH_BOUND` (5) applies in every setting. The absolute `< 20 s` bound applies only when `globalThis.__stryker__` is undefined, i.e. outside Stryker; that global is defined by `@stryker-mutator/vitest-runner`'s setup (`globalThis[inject("globalNamespace")]`, namespace `__stryker__` = `INSTRUMENTER_CONSTANTS.NAMESPACE`). If the first pair is over either bound, a second pair is measured and the minimum time at each size decides (this only resists load spikes: a non-linear lowering is over the bound in every pair). The count, type-error and flow assertions are unchanged and run on the first n run. The test title changed from "... are extracted within 20 s" to "... are extracted in time linear in n (and within 20 s)". It is in no skip list or budget file; `scripts/test-time-budgets.json` has no entry for it, so the default applies. T-P2-120's failure list names the old title, so its rebase must follow the new one. The test is not added to `stryker.config.skip.json` (Pitfall, D-15 Decision 13).
- Why n = 10,000 and n/4: at n/4 a run takes 1.7 to 2.8 s uninstrumented and 3.2 to 5.8 s instrumented, at n 6.6 to 11 s and 12 to 18 s. Every timing is seconds long, so the ratio is not dominated by timer or GC noise. A smaller denominator (n/8, n/16) puts the tsc project load (about 0.25 s, constant) and start-up costs into the denominator. The warm-up keeps JIT and checker start-up out of the n/4 run. Growing n to 20,000 doubles the cost and was already superlinear when linear (6.6 → 15.1 s from 10k to 20k, GC), so it does not separate better per second spent. Bound 5: linear min-of-pair ratios were 3.1 to 4.5 (worst 4.54, a single run at load 11) and the guarded regressions were 5.6 to 11.1. 5 is close to the geometric mean of 4 and 6.5.
- Planted regressions (all reverted; `git status` clean after each):
  - R1 = "revert the index lookup it names": `namedRecordOf` (`packages/front/src/types.ts`) put back to its pre-T-CHK-45 body, `new Set(caches(ctx).ids.values())` plus a walk of every declaration per mapped object literal.
  - R2 = "a checkpoint that copies the mapper's tables": `checkpoint()` copies `decls`, `ids`, `aliases` and the four sets again.
  - R0 = the `plainObject` tag-field walk of every declaration. It costs about 0.6 s at 10k, inside noise, and also survived the old 20 s test (T-CHK-45 handoff). It is not a target.
  - R3 = a linear 1.6 ms busy-wait per literal, used to probe the absolute bound.
- Measurement table (ms; `bench` = a throwaway `extractProgram` script, deleted; `vitest` = the test itself; `sandbox` = Stryker `--dryRunOnly`, front instrumented, perTest coverage):

  | setting | code | n=625 | n=2,500 | n=10,000 | ratio n / (n/4) | load1 |
  |---|---|---|---|---|---|---|
  | bench, uninstrumented | main | 608–631 | 1,681–1,765 | 6,605–6,721 | 3.7–4.0 | 3–8 |
  | bench, uninstrumented | R1 | 707 | 2,107 | 13,672 | 6.5 | 8.5 |
  | bench, uninstrumented | R2 | 748 | 3,653 | 30,329 | 8.3 | 8.5 |
  | bench, uninstrumented | R0 | – | 1,724–1,735 | 6,573–6,618 | 3.8 | 4 |
  | vitest, uninstrumented (7 runs) | branch | – | 1,829–4,459 | 6,692–14,225 | 3.5–4.5 after the retry (one spike 7.0 → retry 4.28) | 11–17 |
  | vitest, uninstrumented (3 runs) | R1 | – | 2,422–3,247 (pairs) | 15,142–17,930 | 6.25, 6.83, 5.59 → FAIL | 16 |
  | vitest, uninstrumented (2 runs) | R2 | – | 3,324–4,276 | 33,255–38,459 | 10.0, 9.7 → FAIL | 16 |
  | vitest, uninstrumented | R3 | – | – | 24,195 | under 5 | 15 |
  | full front dry run (4 workers) | branch | – | 5,841 | 18,053 | 3.09 | 13 |
  | sandbox, this test only (4 runs) | branch | – | 3,180–3,465 | 12,289–13,922 | 4.38, 3.67, 3.93, 3.79 | 16–18 |
  | sandbox, this test only | R1 | – | 6,014 / 5,568 | 61,620 / 69,552 | 11.07 → FAIL | 13 |
  | sandbox, this test only | R2 | – | 7,004 / 4,818 | 49,145 / 41,085 | 8.53 → FAIL | 16 |

  The "this test only" sandbox runs used two temporary, uncommitted configs (`stryker.t137tmp.config.mjs` = the committed config with `vitest.configFile` pointing at `configOf("front")` narrowed to `scale-sweep.test.ts` and this test's title; deleted). Timings were captured with a temporary `T137_LOG` append line in the test, which was removed before the commit.
- Acceptance:
  - [x] measurement table: above (setting, n, ms, including R1 and R2).
  - [x] the planted regression fails uninstrumented and instrumented:
    - R1 → the test FAILS uninstrumented (3/3 runs: 6.25, 6.83, 5.59 ≥ 5) and instrumented (11.07). The old test passed R1 uninstrumented at load 13 to 16: R1's n run took 15 to 18 s, under 20 s.
    - R2 → the test FAILS uninstrumented (10.0, 9.7) and instrumented (8.53).
  - [x] `npx vitest run packages/front/test/scale-sweep.test.ts -t "10,000 interfaces, each"` × 20, `xargs -P8` → 20/20 exit 0 (load 12.05 before, 16.69 after).
  - [x] one front instrumented dry run: `TSL_STRYKER_PACKAGE=front TSL_STRYKER_SKIP_FILE=.tmp/skip-front.json npx stryker run stryker.config.mjs --dryRunOnly --disableBail` → exit 0, "Initial test run succeeded. Ran 7803 tests in 19 minutes and 21 seconds"; this test 5,841 / 18,053 ms, ratio 3.09. The skip file is the `front` array of T-P2-120's `.tmp/skip-try.json`, copied read-only: 46 names, not 44, and none of them is this test.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): the diff touches only a test file).
- Implementer mutations (test code; each reverted):
  - ratio assertion removed, with R1 planted → test PASSES. The ratio is what kills R1; the old absolute bound alone did not.
  - `LINEAR_GROWTH_BOUND` 5 → 7, with R1 planted → PASSES. The bound value matters.
  - absolute-bound guard inverted (`if (instrumented)`), with R3 planted → PASSES. With the real guard R3 FAILS ("expected 24195 to be less than 20000"). The uninstrumented absolute bound is live.
  - the retry branch has no killing mutation, by design. It only adds measurements and keeps the minimum, and every regression above is over the bound in both pairs (R1/R2 failure messages list both pairs). Removing it changes only load-flake resistance (the spike run above: 7.0 → 4.28).
- Gates:
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`
  - `node scripts/check-plan.mjs` → exit 0, 674 tasks valid (stale-tracker warning only, by design on a branch)
  - `npx vitest run packages/front` → 128 files, 7963 passed, exit 0 (load about 17)
  - check-step 68 (the time budget, whose measured durations this diff changes) → exit 0, "12683 tests judged, 0 over budget: OK". The new test is the second tightest at 1.43 of its default budget (10,010 ms × margin 2), so reviewers should watch it under heavy load.
  - No generator output can change (a test-only diff), so no generator `--check` was run.
  - `git diff --stat main...HEAD` → only the task file and `packages/front/test/scale-sweep.test.ts` (inside touches); no tracker edits.
- Open: the full gate is the reviewer's (§9 step 5 or the train). T-P2-120 can drop this test from its failure list after rebasing.

### 2026-12-12T14:30Z · wf51-rev-T-P2-137 · review (approved (train))
- Branch rebased onto `main` e7c8506df (clean, no conflict; main's front change `src/lower/module.ts` is outside this diff). All runs below are on the rebased tree.
- §9.1 checks: diff = the task file + `packages/front/test/scale-sweep.test.ts` only (inside touches); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Not added to `stryker.config.skip.json` (Pitfall respected). Count, type-error and flow assertions unchanged. `globalThis.__stryker__` confirmed as the detection: `@stryker-mutator/vitest-runner` `dist/src/stryker-setup.js` does `globalThis[inject('globalNamespace')] ||= {}` and the api's `INSTRUMENTER_CONSTANTS.NAMESPACE` is `__stryker__`; no config overrides it. Deviations judged: the title change is honest (the 20 s bound is no longer unconditional); T-P2-120's failure list must follow the new title on its rebase (its own task).
- Acceptance re-run:
  - [x] planted regression fails uninstrumented (reviewer's own plants, reverted, `git status` clean after each): R1 (`namedRecordOf` back to `new Set(ids.values())` + a walk of `decls.values()`) → FAIL 3/3, ratios 5.83, 5.95, 5.98 (n run 13.5–14.6 s, i.e. under the old 20 s bound: the old test would have passed), load 11–15. R2 (`checkpoint()` also copies `decls` and `ids`) → FAIL, ratio 9.67 (n 32.8 s), load 10. Instrumented: not re-planted (one Stryker dry run per plant); the implementer's sandbox ratios 11.07 / 8.53 stand.
  - [x] `npx vitest run packages/front/test/scale-sweep.test.ts -t "10,000 interfaces, each"` × 50, `xargs -P8` → 50/50 exit 0 (load 10.4 before, 20.8 after). Reviewer sampled 50 (policy 2026-11-30).
  - [x] one front instrumented dry run: `TSL_STRYKER_PACKAGE=front TSL_STRYKER_SKIP_FILE=$PWD/.tmp/skip-front.json npx stryker run stryker.config.mjs --dryRunOnly --disableBail` → exit 0, "Initial test run succeeded. Ran 7804 tests in 18 minutes and 13 seconds" (load 8–13). The skip file needs an absolute path (a relative one is resolved in the sandbox: ENOENT). 46 names, none of them this test.
  - [ ] `pnpm check` exits 0: the merge train's full gate (§9.1).
- Reviewer probes (independent of the implementer's list):
  - test mutation: warm-up run (`n/16`) removed, with R1 planted → still FAILS (6.06): the retry supplies a warm n/4 run. The warm-up is robustness only, no detection role; not a defect.
  - observation (no change requested): R1's uninstrumented ratio (5.6–6.8 implementer, 5.8–6.0 reviewer) sits 15–35 % over the bound 5, and the linear worst case is 4.54; a load spike that inflates only the first n/4 run can hide R1 in one run. The old test caught R1 only on a loaded machine, so this is strictly stronger; record it if the bound is ever revisited.
- Pre-merge gate (rebased tree):
  - `npx vitest run packages/front` → 128 files, 7964 passed, exit 0 (load 10–14).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` → exit 0, "12692 tests judged, 0 over budget: OK"; this test is now the tightest at **1.50** of its budget (margin 2, load 14). Watch it in the train's gate under heavy load (an excess is re-run alone once by the step).
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 675 tasks valid (stale-tracker warning only, by design on a branch). No generator output can change (test-only diff); no regenerated artifact listed, so R4 is a no-op.
- Not a solo exception (test-only diff, priority normal, not an exit task): full gate deferred to the merge train.
- baseline-only: n/a (no full run by the reviewer; the train's gate decides).
- verdict: approved (train)
- train: ready

### 2026-12-12T13:33Z · wf51-train-1 · review → done
- full gate: train wf51-train-1, pnpm check exit 0 on the stack top 53212ed0e (main 1d17fbe01 + T-P2-136 + T-P2-137), baseline-only: yes (only the 3 KNOWN-FAILURE evaluate-decision.differential tests; Tests 3 failed | 15767 passed; run-check: all steps passed; step 68: 12696 tests judged, 0 over budget). Load 5-17 (1-min) during the run.
- main moved during the gate (1d17fbe01 → d5fe45056: 6 plan-only commits, task files of other tasks and both trackers); §9 step 3 rule: the stack was re-applied cleanly on d5fe45056 and `node scripts/check-plan.mjs` re-run on it (only input those commits affect).
- Acceptance "`pnpm check` exits 0" ticked from this run. status: done.
