---
id: T-P4-23
title: "The absolute wall-clock bounds of the scale tests fail on the GitHub runner: make them hold on both hosts without hiding a regression"
phase: P4
lane: drt
status: in-progress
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
- [x] Each changed bound fails on its planted regression locally — `npx vitest run <file> -t "<name>"` with the plant → fails; without → passes
- [x] 50 solo runs of each changed test pass locally (policy 2026-11-30: targeted `-t`, parallel)
- [ ] The tests pass in a `check` workflow run on GitHub — run id recorded
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A ratio of two short timings is noise (T-P2-137 chose n = 10,000 for that reason); a warm-up run keeps JIT and checker start-up out of the smaller run.
- Stryker's instrumented runs (`globalThis.__stryker__`) slow both sizes alike; keep that case working.

## Out of scope
- The CI workflow, the check profile and step 68 (T-P4-22). Changing what the tests extract or translate.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13T07:45Z · wf64-impl-T-P4-23 · claimed → in-progress → review
- Did (test files only, inside touches):
  - `packages/front/test/scale-sweep.test.ts`: both interface cases now go through one helper, `extractScales`, with two quotients measured in the same process. (1) growth: n against n/4 under `LINEAR_GROWTH_BOUND` 5 (T-P2-137's design, after a warm-up at n/16; the 20,000-interface case gains it). (2) host: the n extraction against `checkerPass` over the same project, under `CHECKER_MULTIPLE` (literals 6, interfaces 4). `checkerPass` opens the project with `withProject` and asks the adapter, for each name a top-level statement declares, its type and type text, plus each property's type and text. It lowers nothing, and it asserts it asked something. This replaces both absolute 20 s bounds. The host quotient applies only uninstrumented, as the 20 s bound did (T-P2-137: Stryker instruments the lowering and the adapter, not the checker). The one-retry, fastest-of-each-kind rule from T-P2-137 covers both quotients. `TSL_SCALE_LOG=<file>` logs one line per case, as in scale-translate.
  - `packages/translate/test/scale-translate.test.ts`: `MAX_RATIO` 8, `SPLIT`, `RUNS` and the clock are unchanged. A measurement over the bound is repeated once, and the lower ratio decides. A full-size run over `BUDGET_MS` fails at once, with no repeat. The measurement loop moved into `measure()` unchanged.
- Why this design: an extraction spends about half its wall-clock time waiting on the TypeScript 7 checker, which is another process (probe: lowering 7.8 s wall, 3.7 s of node thread CPU, at 10,000 literals). The runner took 2.5–3.5× as long as this machine (21–31 s against 7–9 s), so no single absolute number holds on both hosts. The checker pass pays the same project load, round trips and decoding, and none of the lowering, so the quotient follows host speed. Rejected calibrations: the project-load phase alone (`onLoaded`: 0.3–0.5 s, too short and too noisy), and a pure-JS micro-benchmark (it would not track the IPC share).
- Measurements (ms; host = n / checker pass, growth = n / (n/4)):

  | setting | case | n | checker pass | growth | host |
  |---|---|---|---|---|---|
  | this machine, load 14–21 (probe + test runs) | literals 10,000 | 8,505–9,290 | 2,332–2,650 | 3.33–3.94 | 3.67–3.98 |
  | same | interfaces 20,000 | 5,997–6,848 | 2,345–2,551 | 3.38–3.53 | 2.49–2.68 |
  | `taskset -c 0-1` beside 4 busy loops (2.4× slower wall: the runner's slowdown, where the old 20 s bound fails at 20.7–24.5 s) | literals | 20,710–24,549 | 5,007–6,968 | 3.46–3.76 | 3.20–4.35 |
  | same | interfaces | 14,857–15,231 | 5,296–6,705 | 3.39–3.73 | 2.27–2.83 |
  | 50 parallel runs (`-P8`, load 19.6–25.4) | literals | – | – | 3.38–3.85 | 3.24–3.99 |
  | same | interfaces | – | – | 3.19–3.61 | 2.39–2.79 |

  No run of the 50 needed the retry.
- Planted regressions (in `packages/front/src/types.ts` / `packages/translate/src/scoped-names.ts`; each reverted with `git checkout --` that file, `git status` clean after each):
  - R1, T-P2-137's: `namedRecordOf` walks every decl with `new Set(ids.values())` → literals FAIL 2/2 on growth (5.57, 5.79; host 6.99, 7.08).
  - R2, T-P2-137's: `checkpoint()` copies `decls`, `ids` and `aliases` → interfaces FAIL (growth 11.95, host 19.42; n 42–43 s) and literals FAIL (growth 8.79, host 16.91).
  - R3, constant factor: busy-wait per `namedRecordOf` call. +1.6 ms (T-P2-137's) → literals FAIL 2/2 on host (11.17, 10.81; growth 3.9 passes). +0.9 ms (extraction about 2.1× slower) → FAIL 2/2 (8.11, 7.93), and FAIL on the emulated slow host (8.04).
  - R4, constant factor: busy-wait +0.3 ms per `checkpoint()` (20,000-interface extraction 6 → 11.8 s) → interfaces FAIL 2/2 on host (5.50, 5.33), and FAIL on the emulated slow host (5.50).
  - Q, T-OUT-22's quadratic: `bind` copies `t.bound` on every binding → "20,000 locals" FAIL 2/2. Ratios 17.59 then 16.86 after the repeat, and 16.61 / 16.90. Every 8th binding: 11.44 / 12.29 and 11.33 / 11.74. The repeat never hides it.
  - Each plant passes the old growth-only check where expected (R3, R4 growth 3.8–3.9 < 5). So the host quotient is what kills the constant-factor regressions.
- Acceptance:
  - [x] planted regressions: above (`npx vitest run packages/front/test/scale-sweep.test.ts -t "10,000 interfaces"` / `-t "20,000 interfaces"` / `-t "interfaces"`; `npx vitest run packages/translate/test/scale-translate.test.ts -t "20,000 locals"`). Without a plant every case passes (rows above).
  - [x] 50 solo runs: `seq 1 50 | xargs -P8 … npx vitest run packages/front/test/scale-sweep.test.ts -t "interfaces"` → 50/50 exit 0 (both changed tests in each run; load 17.6 before, 21.8 after). `seq 1 50 | xargs -P8 … npx vitest run packages/translate/test/scale-translate.test.ts` → 50/50 exit 0. Ratios: locals 4.55–6.31, classMethods 3.57–4.75, topLevel 3.63–4.60, no repeat triggered (load 19.2 before, 20.1 after).
  - [ ] GitHub `check` run: **requested**. The orchestrator or owner pushes `tsl/T-P4-23-scale-bounds-ci-host` (agents never push) and dispatches `check`. This branch is based on `main`, which lacks T-P4-22's workflow fixes; the meaningful run is on T-P4-22's branch with this commit applied, or after both land. Run 49076696779 on T-P4-22's branch gave no scale evidence: it failed at "Check out the pinned qadi sibling" (exit 128) before `pnpm check`. The vitest failure lines of the census runs (48852747329, 49017470493, 49006505177) are no longer in `gh run view --log` (capped echo or log pipeline), so the CI numbers used are those in this task's Why section.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 / the train (no §7 exception: test files only).
- Implementer mutations (test code, each reverted):
  - host assertion removed, with R4 planted → test PASSES (killed by the host assertion; growth 3.8 < 5).
  - `CHECKER_MULTIPLE.literals` 6 → 9, with R3 +0.9 ms → would pass (measured host 7.93–8.11 < 9). The value matters. Interfaces 4 → 6, with R4 → would pass (5.33–5.50).
  - `checkerPass` asks nothing (`typeAt` replaced with `undefined`) → FAILS "expected 0 to be greater than 0" (the guard is live).
  - Instrumented path, run with `NODE_OPTIONS='--import=data:text/javascript,globalThis.__stryker__={}'` → passes, log "checker pass: not judged (instrumented)", growth 3.48. Inverting it into the uninstrumented path is the same as removing the host assertion (killed above).
  - The retry and repeat branches (scale-sweep's second pair, scale-translate's second `measure`) have no killing mutation, by design (T-P2-137's precedent). They only add measurements and keep the lower one, and every plant above is over its bound in both. The `first.fullWall <= BUDGET_MS` guard on the repeat is equivalent in outcome: an over-budget run fails the budget assertion either way, and the guard only saves the repeat's time.
- Pre-review gate:
  - `npx vitest run packages/front` → 133 files, 8148 passed, exit 0 (load 19.5).
  - `npx vitest run packages/translate` → 174 files, 3183 passed, exit 0 (load 11.1). The first run had 4 failures in `oracle.test.ts` / `oracle-post-state.test.ts`: an `ld.lld` undefined symbol `…TsLean_TslValue_toJson`, from a truncated 736-byte `.lake/build/ir/TsLean/Value.c.o.export` in this worktree's copied `.lake`. That is an environment artefact; no Lean or translate source changed. I deleted the truncated object (with its hash and trace), ran `lake build tsl-oracle`, and the re-run was green.
  - Check-step 68, whose measured durations this diff changes: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` → exit 0, "12900 tests judged, 0 over budget: OK". The 10,000-literal test is now the tightest at **1.75** of its budget (was 1.43–1.50; the checker pass adds about 2.4 s). The allowance is 2.0 × the load factor, so watch it in the train's gate under heavy load. The step re-runs an excess alone. The 20,000-interface test has its own budget of 13,444 ms × 2 and is not among the tightest.
  - No other check-step input changes: no refusal code, TSIR, translator output or Lean.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 687 tasks valid; no generator output can change (test-only diff); `git diff --stat main...HEAD` → the two touched test files and this task file; no tracker edit.
- Deviations: the 20,000-interface test keeps its title "… extracted within 20 s …", because the title is the id of its explicit budget in `scripts/test-time-budgets.json` (check-step 68). Renaming it would need a `scripts/**` edit outside touches. A comment above the test says so. The 10,000-literal test (no explicit budget) is renamed to "… in time linear in n (and within a multiple of a checker pass)". The watch item `tests/tsl-census-readonly.test.ts` did not recur in any evidence available here, so it was not diagnosed (per the task).
- Open: the GitHub run (above). Next: T-P4-22 can rebase on this for its green run.

### 2026-12-13T08:55Z · wf64-rev-T-P4-23 · review → in-progress (changes requested)
- Reviewed `4dc0b8fa7`..`62244b650` (merge-base `b08fdbbb9`; main at `ff9056d15`, plan-only since). Diff inside touches: the two test files plus this task file. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Re-ran (load 15–17): `TSL_SCALE_LOG=… npx vitest run packages/front/test/scale-sweep.test.ts packages/translate/test/scale-translate.test.ts` → 37 passed. interfaces 20000: growth 3.72, host 2.99 (n 5,896 ms, checker pass 1,971 ms). literals 10000: growth 3.86, host 3.93. locals 4.94, classMethods 4.01, topLevel 4.16.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 0.
- Independent probe (bounce): a constant-factor slowdown in the checker adapter. I planted a 0.1 ms busy-wait at the top of the `try` in `contain()` (`packages/front/src/tsapi.ts:311`), which every adapter call goes through, then reverted it (`git checkout --`, status clean). `TSL_SCALE_LOG=… npx vitest run packages/front/test/scale-sweep.test.ts -t "interfaces"` → **both tests PASS**:
  - interfaces 20000: n 55,974 ms (was about 6,000), checker pass 16,787 ms, growth 3.91, host 3.33 < 4;
  - literals 10000: n 99,873 ms (was about 8,300), checker pass 16,916 ms, growth 4.03, host 5.90 < 6.
  The extraction became 9–12× slower and is not caught. The old absolute 20 s bound fails both (56 s and 100 s). The cause is that `checkerPass` reads the checker through front's own `CheckerAdapter` (`withProject(...).adapter`: `typeAt`, `typeText`, `properties`, `typeOfSymbol`, all wrapped by `contain`). So the calibration contains code under test, and a slowdown on the adapter path slows the reference too (here 2.0 s → 16.8 s). This misses the Goal ("a constant-factor slowdown relative to the same host still fails") and Instruction 2 (no weakening). The slow path is a realistic one: `contain()` already keeps the stack read (`queryOfPanic`) off the hot path by design, and the adapter is half of what the lowering does per declaration.
- Findings:
  - [ ] **F1 (blocking): the host calibration must not run through the code under test.** Measure `checkerPass` against the native checker directly (`LoadedProject.program`'s checker, i.e. the TS 7 API calls `getTypeAtLocation` / `typeToString` / `getPropertiesOfType` / `getTypeOfSymbol` that `tsapi.ts` itself wraps), not through `adapter` / `contain` / `wrapType`. Or use another reference that shares no front code on the per-declaration path (the project load is shared, but it is about 0.3–0.5 s and also counted in the extraction). Re-derive `CHECKER_MULTIPLE` from the new quotient, on this machine and on the emulated slow host (`taskset -c 0-1` + busy loops), as before.
  - [ ] **F2: add the adapter plant to the recorded plants.** A busy-wait in `contain()` (0.1 ms per call is about 10×; also a smaller one that makes the extraction about 2× slower, comparable to R3/R4) must fail each changed interface test on the host quotient, on this machine and on the emulated slow host. Record it as `plant → result` beside R1–R4.
  - [ ] **F3: update the comment above `CHECKER_MULTIPLE`.** It must say what the calibration reads (native checker, not the adapter) and why ("the lowering's own cost per unit of host speed" is false while the adapter is in both sides).
  - [ ] Keep what is sound: the growth quotient for the 20,000-interface case, the Stryker path, the title/budget-id deviation (accepted: renaming would need `scripts/test-time-budgets.json`, outside touches), and the scale-translate repeat-once rule (an over-budget run is not repeated; a quadratic plant is over the bound in both measurements).
- Not run because the outcome is a bounce (§9 order): the 50-run sample, the pre-review gate on the rebased tree, check-step 68, R4 (no regenerated artifacts are listed). The GitHub-run acceptance item stays open as the implementer recorded. Note for the next round: the 10,000-literal test at 1.75 of its step-68 allowance will move with the new calibration; re-measure it.
- Mutations of the new test code (reviewer): the adapter plant above is the decisive survivor. No implementation code changed (test-only diff).
- baseline-only: n/a (no full gate: changes requested).
