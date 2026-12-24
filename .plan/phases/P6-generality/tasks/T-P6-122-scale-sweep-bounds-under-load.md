---
id: T-P6-122
title: "scale-sweep's linearity bounds hold on a shared machine, and still fail a lowering that is not linear"
phase: P6
lane: process
status: done
owner: wf141-impl-T-P6-122
claimed_at: 2026-12-24T12:03Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/scale-sweep.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-122 — scale-sweep's linearity bounds hold on a shared machine, and still fail a lowering that is not linear

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by wf138-rev-T-P6-115, from the full check of T-P6-115.

## Goal
The two `extractScales` cases of `packages/front/test/scale-sweep.test.ts` pass on unchanged front code at the loads this machine has, and still fail the regressions they guard.

## Why
The cases compare wall times: growth from n/4 to n (bound 5), and the extraction against a checker pass (`CHECKER_MULTIPLE`: 6 for literals, 4 for interfaces). Measured on 2026-12-23 and 24, with `packages/` of `main` afb2d5305:

| Run | Failed |
|---|---|
| The file alone, worktree of T-P6-115 | 4 of 17 |
| The file alone, `main` afb2d5305 and c45549718 | 0 of 16 |
| `-t "10,000 interfaces"` alone, the three trees | 0 of 15 |
| `packages/front`, 4 vitest workers (the setting of `main`) | 2 of 2 |
| `packages/front`, 8 vitest workers | 0 of 2 |
| Full check of T-P6-115, 8 workers | 1 of 1 |

`packages/` was byte-identical in the T-P6-115 worktree and `main` afb2d5305, so the failures on one side only are not explained by the code; the difference between the trees may be chance. The first failure alone began at a load of 9.3.

- Failing values: growth 5.04, 5.19 and 5.59 (bound 5); host 6.31 and 7.86 (bound 6, literals) and 4.12 (bound 4, interfaces). One failure of the file alone was not recorded.
- Passing values at a load below 20: growth mostly 3.6 to 4.9, host for literals 4.3 to 5.95. The margin is small.
- The second measurement does not remove a slow period that covers both.

One such failure turns a full check red and costs its task another one.

## Read first
- The comments of `extractScales`, `checkerPass` and `CHECKER_MULTIPLE`; T-P2-137 and T-P4-23 (why the bounds are quotients)

## Instructions
1. Prefer a measure that other processes do not change much, for example a count of the work done, or CPU time. Note that the checker runs in another process.
2. Do not only raise the bounds: show first that the regressions of T-CHK-45, T-P2-137 and T-P4-23 still fail.

## Acceptance criteria
- [x] The file alone: 50 runs, 0 failures, with the loads recorded
- [x] `packages/front` through the heavy-run queue, or as PROTOCOL §7 says at that time → exit 0
- [x] Hand-applied mutants: a checkpoint that copies the mapper's tables, a walk of every declaration per literal, and a constant-factor slowdown, each killed
- [x] `node scripts/check-plan.mjs` exits 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Pitfalls
- The test titles are ids in `scripts/test-time-budgets.json`.

## Out of scope
- Other timed tests.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T13:44Z · wf141-impl-T-P6-122 · claimed → in-progress → review
- Did (`packages/front/test/scale-sweep.test.ts` only): `extractScales` no longer judges wall-clock time. It judges three quotients:
  1. growth: thread CPU time of n against n/4;
  2. host: thread CPU time of n against `checkerPass` over the same project;
  3. round trips: the requests sent to the checker process, extraction against `checkerPass` (new, `countRoundTrips`). A count, the same in every run.
  The bounds are per case (`SCALE_BOUNDS`, replacing `LINEAR_GROWTH_BOUND` 5 and `CHECKER_MULTIPLE` 6 / 4): interfaces growth 8, cpu 8.5, round trips 3; literals 6.5, 12, 4. They are bounds of other quantities than the old ones, so the numbers do not compare. A time quotient over its bound is measured once more and the lower one decides, as before, but each quotient now comes from one measurement (the old code divided minima of different ones). Titles unchanged.
- Why: CPU time leaves out the waits for a core and for the checker process. A first probe: `cpu` of the literals 7.6 to 8.2 solo and in the suite, wall 15.8 s against 10 s. CPU time alone lost a regression the old wall quotient saw (mutant `twice` below passed at 7.32 and 11.52), hence the round trips.
- Measured, 100 runs of the whole file (50 before and 50 after the bounds were set per case), start and end loads 11.3 to 38.0:

  | case | growth | cpu | round trips |
  |---|---|---|---|
  | interfaces | 3.55 to 6.09 (bound 8) | 3.38 to 6.71 (8.5) | 380198 / 140009 = 2.72 always (3) |
  | literals | 3.13 to 5.77 (6.5) | 6.81 to 9.56 (12) | 500198 / 140009 = 3.57 always (4) |

- Acceptance:
  - [x] the file alone, 50 runs: `seq 1 50 | xargs -P5 … npx vitest run packages/front/test/scale-sweep.test.ts` → 50/50 exit 0, loads 13.4 to 38.0, no measurement repeated. The first set, under a common growth bound of 6: 50/50 exit 0, loads 11.3 to 37.8, one repeat (interfaces, growth 6.09), which is why the bounds became per case. After the second set only a comment changed, and the branch was rebased.
  - [x] `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` on the rebased tree → exit 0, 212 files, 9804 passed, load 17.0 at the start, `RECORDED` record 108a5b44f91ffa1d.
  - [x] mutants: below, 6 of 6 killed.
  - [x] `node scripts/check-plan.mjs` → exit 0.
  - [ ] `TSL_CHECK_PROFILE=ci pnpm check`: deferred to §9 step 5 / the train (no §7 exception: a test file only).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-122` → 0; `npx vitest run tests/vitest-projects.test.ts` → 7 passed. No generator or check-step input changes, except the durations check-step 68 reads, which D-21 excludes.
- Probes. Planted in `packages/front/src`, each reverted, `npx vitest run … -t interfaces`; I = interfaces, L = literals; two numbers = first and repeated measurement:
  - `copy` (`checkpoint()` copies `decls`, `ids`, `aliases`; T-CHK-45) → I FAIL (growth 15.51, 13.79; cpu 60), L FAIL (11.81, 11.23; cpu 51)
  - `walk` (`namedRecordOf` walks every declaration; T-P2-137) → L FAIL (growth 6.86, 7.74; cpu 16.18, 16.28). An earlier run gave cpu 15.79, 14.76. I does not reach it.
  - `cp0.3` (0.3 ms busy-wait per checkpoint; T-P4-23 R4) → I FAIL (cpu 12.80, 12.44), L FAIL (23.44, 19.30)
  - `nr0.9` (0.9 ms per `namedRecordOf`; T-P4-23 R3) → L FAIL (cpu 20.78, 17.49)
  - `ct0.01` (0.01 ms per `contain`; T-P4-23 F2) → I FAIL (cpu 11.56, 10.21), L FAIL (19.98, 24.48)
  - `twice` (`contain` asks every question twice) → I FAIL (round trips 5.43), L FAIL (7.07); cpu alone passes both
- Mutations of the test's own code:
  - host assertion removed, with `cp0.3` planted → passes, so that assertion is what kills it
  - growth assertion removed, with `copy` planted, instrumented path (`globalThis.__stryker__`) → passes; with the assertion → FAIL (16.12, 10.95)
  - the counted channel method renamed (what a TypeScript update could do) → FAIL "the requests of the checker pass are counted", never a silent pass
  - instrumented path, unchanged front → passes. `process.threadCpuUsage` removed → passes (wall growth and round trips judged, cpu not)
  - the repeat has no killing mutation, by design (T-P2-137): it only lets the lower of two measurements decide
- Tree: 509089156e2a at ac3784fb3, base 5b2039585 (before this entry)
- Baseline-only: not run (full check deferred)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open:
  1. Not seen by any of the three quotients: a question that costs the checker more CPU at the same number of questions. The old wall quotient saw part of it. Only the test's 150 s timeout is left for it.
  2. `countRoundTrips` reads `API.client.channel.requestBytesSync`, which TypeScript does not declare; a move of it fails the test with the message above.
  3. A front change that asks the checker over about 10 % more on purpose must raise `roundTrips`, with its reason.
  4. Not run on the GitHub runner. The pinned Node 22.22.0 has `process.threadCpuUsage` (documented from 22.19.0).
  5. With `walk` the growth quotient alone is close to its bound (6.86 against 6.5); the cpu quotient kills it clearly. Under Stryker only growth is judged, and `walk` was not measured there on the CPU clock (T-P2-137 measured 11.07 on the wall clock).
- Next: the reviewer samples 50 runs; `TSL_SCALE_LOG=<file>` logs the quotients of every run.

### 2026-12-24T14:43Z · wf141-rev-T-P6-122 · review → in-progress (changes requested)
- Did: §9 steps 1 to 4 on d176b1338. Not rebased, no pre-merge gate, no full check (not approving). Tracker diff empty, diff inside `touches`, titles unchanged.
- Findings:
  - [ ] **F1. The `walk` regression (T-P2-137) is not reliably killed.** Mutant: in `namedRecordOf`, `caches(ctx).recordsShaped(fieldSignature(fields))` → `caches(ctx).decls.values()`, the walk that T-CHK-45 replaced. `-t "10,000 interfaces"`, P3, loads 16.5 to 38.4: **1 of 24 runs passes** (load 16.50, growth 6.07, cpu 10.26). With 3 runs of `-t interfaces`: 26 of 27 killed. Control: the test of `main` on the same mutant kills it 8 of 8 (growth 5.41 to 6.34, bound 5). So on this mutant the new test is weaker than the old one, and criterion 3 ("each killed", unticked here) does not hold.
  - [ ] **F2. The table above `SCALE_BOUNDS`, and Open 5 of the handoff, are wrong for `walk`.** They give the least mutant values as growth 6.9 and cpu 14.8, and say the cpu quotient kills it clearly. Over the 27 runs the least are growth 5.21 and cpu 9.92. Unchanged code reaches 5.77 and 9.56, so the growth ranges overlap and the cpu ranges are 4 % apart: no pair of bounds has a margin on both sides at this n. 14 of the 24 runs were caught by growth and 9 by cpu only. Also `ct0.01`, interfaces: single measurements go down to cpu 9.04 (table: 10.2); still killed 12 of 12.
  - Direction, the choice is the implementer's: separate the ranges instead of moving a bound inside the overlap. For example a larger n for the literals (the walk is quadratic, so its share grows with n), a wider step for growth (n/8), or a steadier denominator (the checker pass took 610 to 1116 ms in these runs; it is the noisy side). A count of the work, as for the round trips, would be steadiest. Then give the least values over at least 20 runs of `walk`, not 1 or 2, and correct the table.
- Acceptance re-run:
  - the file alone: `seq 1 50 | xargs -P5 … npx vitest run packages/front/test/scale-sweep.test.ts` → 50/50 exit 0, loads 18.7 to 37.7, no repeat. reviewer sampled 50 (policy 2026-11-30). interfaces growth 3.09 to 5.26, cpu 4.70 to 6.33; literals 4.05 to 5.04, 6.98 to 8.87; round trips 380198 and 500198 / 140009 in all 50.
  - `node scripts/check-plan.mjs` → exit 0. The front suite was not re-run: the findings come first.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-122` → 0.
- Probes (own mutants, `-t interfaces`, reverted): copying checkpoint → both FAIL (growth 14.53, 9.84); 0.2 ms per checkpoint → both FAIL (cpu 11.61, 16.53); `contain` asks twice → both FAIL; `typeAt` alone asks twice → both FAIL (round trips 4.43, 5.86); request counter disabled → both FAIL with the intended message. Test mutants: host assertion off with the 0.2 ms slowdown → passes; round-trip assertion off with `twice` → passes; growth and host off with the copy → passes. So each assertion carries weight.
- Observed, not requested: 0.008 ms per `contain` survives the interfaces case in some runs at loads near 40. It is below the documented mutant. All requests of typescript 7.0.2 pass `requestBytesSync`, so the count is complete.
- Tree: d176b1338, base 5b2039585; main is at 5b7aa6c3c (T-P6-125, no `packages/` change)
- Baseline-only: not run
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: the implementer's new claim instead of a change request: accepted, the task was `todo`. Local Node is v26.13.0; the pinned 22.22.0 is not installed here, so it was not run on it.
- Next: fix F1 and F2. The next review repeats 24 runs of `walk`.

### 2026-12-24T17:16Z · wf141-impl-T-P6-122 · in-progress → review (F1 and F2 fixed)
- Did (`packages/front/test/scale-sweep.test.ts` only):
  - **F1.** The literals case runs at n = 20,000 instead of 10,000, because the share of a quadratic walk grows with n. Its title now begins "20,000 interfaces, each with an object literal" (no entry in `scripts/test-time-budgets.json` names it), so `-t "10,000 interfaces"` no longer selects anything. Its timeout is 2 x `BUDGET_MS`: with the walk, two measurements took up to about 230 s, and the failure should name the quotients. Bounds: literals growth 7, cpu 15 (were 6.5 and 12 at the old n); interfaces cpu 7.5 (was 8.5).
  - **F2.** The table above `SCALE_BOUNDS` holds the new ranges, with run counts and loads. It replaces the values of the first handoff entry, and Open 5 there is void.
- `walk` is the reviewer's mutant (`recordsShaped(fieldSignature(fields))` → `decls.values()`). Ranges are over single measurements, first and repeated:

  | | runs | loads | growth | cpu | killed |
  |---|---|---|---|---|---|
  | literals, unchanged | 50 | 20.0 to 57.1 | 3.96 to 6.17 | 7.56 to 11.86 | none failed |
  | literals, `walk` | 24 | 13.4 to 32.5 | 7.81 to 29.19 | 18.89 to 59.83 | 24 of 24 |
  | interfaces, unchanged | 50 | 20.0 to 57.1 | 4.13 to 5.65 | 4.22 to 6.10 | none failed |
  | interfaces, `ct0.01` | 21 | 11.8 to 33.2 | 3.85 to 6.20 | 7.98 to 13.53 | 21 of 21 |
  | literals, `ct0.01` | 21 | 13.7 to 38.3 | 3.70 to 5.30 | 14.34 to 38.47 | 21 of 21 at cpu 13; 20 of 21 at 15 |

  For `walk`, all 48 measurements are over both final bounds, so growth alone and cpu alone each kill it.
- The bounds moved while measuring. The mutant runs used literals 8 / 13 and interfaces cpu 7.75. The 50 file runs used literals 6.75 / 12 and interfaces 7.75. Those 50 runs reached cpu 11.86, too near 12, hence 15. Every unchanged measurement above is under the final bounds, and every `walk` one over them. The final bounds were then run themselves: `walk` 6 of 6 killed (growth 10.68, cpu 20.89 at the least), `ct0.01` 6 of 6 in both cases.
- Acceptance:
  - [x] the file alone: `seq 1 50 | xargs -P5 … npx vitest run packages/front/test/scale-sweep.test.ts` → 50/50 exit 0, no measurement repeated (bounds as said above). The file was not run 50 times again with the final bounds: the literals bounds are looser, and the interfaces cpu bound of 7.5 is above the 6.71 of all 200 runs recorded in this log.
  - [x] `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front`, final bounds → exit 0, 212 files, 9804 passed, load 23.9 at the start, `RECORDED` record 2b7a1d78db59827d.
  - [x] mutants, `-t interfaces`, 3 runs each, 3 of 3 killed: `copy` (both cases, growth 15.00 at the least), `cp0.3` (both, cpu 11.95 and 22.32), `nr0.9` (literals, cpu 19.84), `twice` (both, round trips 5.43 and 7.07). `walk` and `ct0.01`: the table.
  - [x] `node scripts/check-plan.mjs` → exit 0.
  - [ ] `TSL_CHECK_PROFILE=ci pnpm check`: deferred to §9 step 5 / the train.
- The path under Stryker (growth only), `instrumented` forced to true: unchanged 6 of 6 pass (growth 3.88 to 5.90, loads 64 to 77), `walk` 6 of 6 fail (8.04 to 12.34). No Stryker run was made, so real instrumentation at n = 20,000 is unmeasured.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-122` → 0; `npx vitest run tests/vitest-projects.test.ts` → 0.
- Tree: 33ad86f3a (before this entry), base 5b2039585, not rebased
- Baseline-only: not run (full check deferred)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open:
  1. The literals case costs more: about 20 to 39 s for its n run (wall, loads 23 to 53), against about 8 to 9 s at n = 10,000 and a load near 20.
  2. `ct0.01` can pass the literals case (1 of 21 runs at bound 15); the interfaces case is what kills it. Its least single measurement there is 7.98 against 7.5, and the lower of two measurements decides.
  3. The CPU quotients are not independent of the load: the literals' cpu was at most 9.2 at loads of 19 to 23 and up to 11.86 above 40.
  4. Opens 1 to 4 of the first entry still hold.
- Next: the reviewer repeats `walk` with `-t "20,000 interfaces, each"` (2 to 4 minutes per run).

### 2026-12-24T18:57Z · wf141-rev-T-P6-122 · review, approved (train)
- Did: §9 steps 1 to 5 for the fix of F1 and F2. Runs and mutants were made in two detached worktrees on the branch rebased onto 1a6d4e1d9; the pre-merge gate on the branch itself, rebased again. Both findings are closed. Tracker diff empty; diff = the test and this file.
- Acceptance re-run:
  - the file alone, `npx vitest run packages/front/test/scale-sweep.test.ts`, 50 runs, 5 at a time → **48 of 50 exit 0**. reviewer sampled 50 (policy 2026-11-30). No run failed a quotient. The two others hit the 150 s limits while the machine was out of memory (kernel OOM killer at 18:46:12, load up to 258; my five parallel runs were part of that load): run 46, `20,000 interfaces in one module`, timed out during its repeat (cpu 7.53, then 5.88); run 50, `20000 functions`, 189.7 s against 150 s, a test this diff does not change. Then 12 more runs, 4 at a time → 12 of 12 exit 0, loads 32.5 to 50.9, no repeat.
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` on the rebased tree → exit 0, 214 files, 9838 passed, `RECORDED` record bea78d10a819025b.
  - `node scripts/check-plan.mjs` → exit 0.
  - [ ] `TSL_CHECK_PROFILE=ci pnpm check`: the train's (§9.1), not run.
- Ranges over single measurements (62 unchanged runs):

  | | runs | loads | growth | cpu | killed |
  |---|---|---|---|---|---|
  | interfaces, unchanged | 62 | 31.2 to 257.9 | 3.86 to 5.57 | 3.53 to 7.53 | none failed on a quotient |
  | literals, unchanged | 62 | 27.5 to 163.5 | 3.41 to 7.08 | 6.89 to 14.69 | none failed |
  | literals, `walk` | 24 | 24.2 to 69.0 | 8.46 to 19.59 | 18.49 to 49.07 | 24 of 24 |
  | interfaces, `ct0.01` | 12 | 39.4 to 72.8 | 4.00 to 4.89 | 7.93 to 11.53 | 12 of 12 |

- Mutations (own plants, 3 runs each, reverted): `checkpoint()` copies `decls` and `ids` into new maps → both cases FAIL 3/3 (growth 12.57 at the least); 0.3 ms per checkpoint → both FAIL 3/3 (cpu 10.44 and 19.70 at the least); `contain` asks twice → both FAIL 3/3 (round trips 5.43 and 7.07). Each assertion is needed: only cpu catches the 0.3 ms one, and only the round trips catch the doubled questions on the literals (cpu 13.27 to 13.76).
- Survivors, not findings: the tag-field walk of every declaration in `variantTagFields` (3 of 3 pass, growth 5.47 to 6.12) is R0 of T-P2-137, "not a target"; a checkpoint that only spreads `decls.values()` into an array (3 of 3 pass) costs far less than the copy of the tables.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-122` → 0. Train-bounce guards (8 files) → exit 0, 312 passed. No check-step input changes.
- Tree: 03ab83458 (before this entry), base 0e9f086a9; main has since gained one plan commit
- Baseline-only: not run (the full check is the train's)
- Regenerated artifacts: none listed, R4 does not apply
- Flakes: the two time limits above
- Deviations: none by the implementer. The missing 50 runs with the final bounds are covered by the runs above.
- Open:
  1. The unchanged ranges are wider than the table above `SCALE_BOUNDS` says (it covers loads up to 57). Five runs started together at a load of 64 all measured the literals' cpu at 13.45 to 14.69 against 15, because the checker pass was short (1.3 s against 2.0 to 2.5 s). They are correlated, so the repeat might not help there. If the literals case ever fails on cpu alone, raise that bound to about 17: `walk` stays above it (18.49), and the interfaces case kills `ct0.01`.
  2. For the interfaces the unchanged maximum (7.53) and the least `ct0.01` value (7.93) are 5 % apart; the lower of two measurements decides.

train: ready

### 2026-12-24T19:03Z · orchestrator · review → done
- Did: merged on the pre-merge gate of PROTOCOL §9.2 (D-29) instead of a train. The review of wf141-rev-T-P6-122 stands, its `packages/front` suite run included (exit 0).
- On the tree rebased again (0dcd08746, no code of the task changed), exit 0 each: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs --touches-diff T-P6-122`. The front suite was not repeated.
- `pnpm check`: deferred to the sentinel (§9.2). Baseline-only: not measured.
