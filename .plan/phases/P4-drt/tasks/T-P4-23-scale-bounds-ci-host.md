---
id: T-P4-23
title: "The absolute wall-clock bounds of the scale tests fail on the GitHub runner: make them hold on both hosts without hiding a regression"
phase: P4
lane: drt
status: done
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
- [x] The tests pass in a `check` workflow run on GitHub — run id recorded: 49095500850 (success, 2026-12-13, T-P4-22 branch rebased on main 9d33c1182, which carries this task)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1) — full gate: train wf64-train-1, exit 0, baseline-only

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

### 2026-12-13T09:00Z · wf64-impl-T-P4-23 · in-progress → review (fixes for F1–F3)
- Did (`packages/front/test/scale-sweep.test.ts` only; `scale-translate.test.ts` unchanged this round):
  - **F1:** `checkerPass` no longer goes through front. It opens its own session with `new API({ cwd })` from `typescript/unstable/sync`, as `project.test.ts` already does (the front hygiene rule allows `typescript` in tests). It takes `updateSnapshot({ openProjects: [tsconfig] })`, then `project.program` / `project.checker`. It collects the diagnostics `withProject` collects: config parsing, program and global diagnostics, plus syntactic and semantic diagnostics of `index.ts`. Then it asks the native checker (`getTypeAtLocation`, `typeToString`, `getPropertiesOfType`, `getTypeOfSymbol`) about every declared name and each property. No front module runs inside it: not `withProject`, `CheckerAdapter`, `contain` or `wrapType`. The `answers > 0` guard is kept. The `withProject` import is gone.
  - **F3:** the comment above `CHECKER_MULTIPLE` now says what the calibration reads: the native checker process, its round trips and the decoding of its answers, with none of front's code. So the quotient is the cost of everything front adds on top of the checker (adapter and lowering), per unit of this host's checker speed. It records why the adapter version missed a slowdown in `contain` (review F1), and that Stryker instruments front but not the checker, which is why the quotient is judged uninstrumented. The `extractScales` doc's "host" bullet now says "front (its checker adapter or its lowering)".
  - `CHECKER_MULTIPLE` re-derived, unchanged at literals 6 and interfaces 4. The native pass costs what the adapter pass cost: 2.1–2.4 s here, 4.2–7.2 s on the emulated slow host. The new ranges are below.
- Measurements (ms; host = n / native checker pass; growth = n / (n/4)):

  | setting | case | n | checker pass | growth | host |
  |---|---|---|---|---|---|
  | this machine, load 17–21 | interfaces 20,000 | 6,218 | 2,150 | 3.56 | 2.89 |
  | same | literals 10,000 | 9,796 | 2,358 | 3.79 | 4.15 |
  | `taskset -c 0-1` beside 4 busy loops pinned to the same cores (2 runs; 2.7–2.8× slower; the old 20 s bound fails literals at 26.4–26.5 s) | interfaces | 17,064–17,194 | 5,928–6,902 | 2.79–3.11 | 2.47–2.90 |
  | same | literals | 26,397–26,510 | 6,281–7,174 | 3.48–3.75 | 3.70–4.20 |
  | 50 parallel runs (`-P8`, load 17.9 → 24.2) | interfaces | – | – | 3.24–3.61 | 2.66–2.88 |
  | same | literals | – | – | 3.48–3.73 | 3.91–4.43 |

  No run of the 50 needed the retry. Each multiple lies between the top of its range and the about-2× plant below (interfaces: 2.90 < 4 < 5.01; literals: 4.43 < 6 < 7.73).
- **F2: planted regressions in `contain()`** (`packages/front/src/tsapi.ts`). The plant is a busy-wait at the top of the `try`, `{ const until = performance.now() + us / 1000; while (performance.now() < until) {} }`, applied by a script and reverted with `git checkout --` (`git status` clean after each):
  - A, 100 µs per call (about 10×). This machine: interfaces n 56,983 / 56,540, pass 2,275 / 2,123, growth 3.96, **host 26.63 → FAIL**. Literals n 99,423 / 99,504, pass 2,324 / 2,390, growth 4.03, **host 42.78 → FAIL**. Emulated slow host: interfaces n 138,532 / 128,777, pass 4,619 / 4,946, **host 27.88 → FAIL**. Literals n 225,235 / 227,799, **host 49.44 → FAIL**. (With the adapter-based pass, the reviewer measured host 3.33 / 5.90: PASS.)
  - B, 10 µs per call (extraction 1.85× slower for interfaces, 6.2 → 11.4 s; 1.9× for literals, 9.8 → 18.4 s). This machine: interfaces **host 5.01 → FAIL** (growth 3.70). Literals **host 8.23 → FAIL** (growth 3.87). Emulated slow host: interfaces n 24,485 / 24,492, **host 5.78 → FAIL**. Literals n 49,934 / 52,893, **host 7.73 → FAIL**.
  - Both plants pass the growth quotient (3.7–4.0 < 5). So the host quotient against the native checker is what catches them.
  - R3/R4 re-checked against the new calibration (this machine; both busy-waits planted together in `packages/front/src/types.ts`: +0.3 ms per `checkpoint()`, +0.9 ms per `namedRecordOf`). Interfaces: only `checkpoint` is on their path, **host 5.47 → FAIL** (was 5.33–5.50). Literals: both plants, **host 12.70 → FAIL**. R1, R2 and Q are growth or translate plants and do not depend on the calibration; their earlier results stand.
- Implementer mutations (test code, each reverted):
  - calibration routed back through the adapter (the previous revision) + plant A → both PASS (the reviewer's measurement above). Killed by the native pass (A FAILs, above).
  - `checkerPass` asks nothing: `getTypeAtLocation` replaced by `undefined`, and the diagnostic counts dropped → `npx vitest run packages/front/test/scale-sweep.test.ts -t "20,000 interfaces"` FAILS "expected 0 to be greater than 0".
  - Instrumented path: `NODE_OPTIONS='--import=data:text/javascript,globalThis.__stryker__={}' … -t "interfaces"` → 2 passed, "checker pass: not judged (instrumented)", growth 2.20 / 3.78.
  - Earlier rows (host assertion removed; multiples raised; retry/repeat equivalence) still apply unchanged.
- Acceptance:
  - [x] planted regressions: above, plus R1–R4 and Q from the first entry (`npx vitest run packages/front/test/scale-sweep.test.ts -t "interfaces"`). Without a plant both pass (rows above).
  - [x] 50 solo runs: `seq 1 50 | xargs -P8 … npx vitest run packages/front/test/scale-sweep.test.ts -t "interfaces"` → 50/50 exit 0 (both changed front tests in each run). Load 17.9 before, 24.2 after. `scale-translate.test.ts` is unchanged since its 50/50 in the first entry.
  - [ ] GitHub `check` run: still **requested**, as in the first entry. The owner or orchestrator pushes and dispatches; agents never push.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 / the train (no §7 exception: test files only).
- Pre-review gate (branch base `b08fdbbb9`; `main` has moved to `0ac733962` with T-P6-20's code. The touched files are disjoint from it, and the reviewer rebases per §9):
  - `npx vitest run packages/front` → 133 files, 8148 passed, exit 0 (load 19.9).
  - `npx vitest run packages/translate` → 174 files, 3183 passed, exit 0 (load 16.8).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` → exit 0, "12900 tests judged, 0 over budget: OK". The 10,000-literal test is the tightest at **1.71** of its allowance (1.75 last round; the allowance is 2.0 × the load factor). The 20,000-interface test is not among the five tightest.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 687 tasks valid (1 warning: `.plan/TRACKER.md` stale, by design on a branch); `git diff --stat main...HEAD` → the two touched test files and this task file; no tracker edit.
- baseline-only: n/a (no full run by the implementer).
- Open: the GitHub run. The reviewer's §9 step 5 / train on the rebased tree.

### 2026-12-13T10:25Z · wf64-rev-T-P4-23 · review (approved (train))
- Reviewed round 2 (`6d59de0cb`, F1–F3). Rebased onto `main` `0ac733962` (clean; branch head now `39462e321`), every check below on the rebased tree. Diff inside touches: the two test files plus this task file. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Not a §7 exception (test files only), not an exit task: merge train.
- F1 verified: `checkerPass` opens its own `new API({ cwd })` session from `typescript/unstable/sync` and calls the native `program` / `checker` only; no front module on its path. Throwaway probe (a script outside the repo, same API calls, 3-declaration project) → it visits every interface and const and reads each property's type (`I0 [a0:number, b:string]`, `v0 I0 …`, `I1 …`). F3: the comment above `CHECKER_MULTIPLE` states what the calibration reads and why; accurate. F2: recorded; my own plants below cover the same path independently.
- Acceptance re-run (load 13–16): `TSL_SCALE_LOG=… npx vitest run packages/front/test/scale-sweep.test.ts packages/translate/test/scale-translate.test.ts` → 37 passed. interfaces 20000: growth 3.57, host 2.78 (n 6,424, pass 2,312 ms); literals 10000: growth 3.69, host 4.41 (n 10,141, pass 2,300 ms); locals 5.61, classMethods 4.50, topLevel 4.03.
- Repeated runs: reviewer sampled 50 (policy 2026-11-30). `seq 1 50 | xargs -P8 … npx vitest run packages/front/test/scale-sweep.test.ts -t "interfaces"` → 50/50 exit 0 (load 16.3–24.3); interfaces growth 2.78–3.66, host 2.61–2.91; literals growth 3.37–3.76, host 3.96–4.52; no retry triggered. `seq 1 50 | xargs -P8 … npx vitest run packages/translate/test/scale-translate.test.ts` → 50/50 exit 0; locals 4.60–6.52, classMethods 3.40–4.73, topLevel 3.51–4.87; no repeat triggered.
- Independent probes (each reverted with `git checkout --`, `git status` clean after each):
  - P1, duplicated native reads: `contain()` calls `read()` twice (every adapter round trip doubled; a realistic regression, not a busy-wait). `-t "interfaces"` → **both FAIL** on host (load 23.5–24.2): interfaces n 11,165/11,556 vs pass 2,301/2,389, growth 3.75, host 4.85 ≥ 4; literals n 17,214/16,414, growth 3.82, host 7.08 ≥ 6. Growth passes, so the host quotient is what kills it (removing the host assertion would let it pass).
  - P2, mild quadratic in the translator: a scan of `t.log` per binding in `scoped-names.ts` `set` → "20,000 locals" PASSES, ratio 7.44 < 8, no repeat triggered. Not attributable to this task: `MAX_RATIO` 8 and `SPLIT` are unchanged, the first measurement is under the bound so the new repeat never runs; the task's own quadratic plant (Q, ratios about 16) fails in both measurements. Pre-existing sensitivity limit of the ratio, recorded only.
  - Instrumented path: `NODE_OPTIONS='--import=data:text/javascript,globalThis.__stryker__={}' … -t "interfaces"` → 2 passed, "checker pass: not judged (instrumented)", growth 3.14 / 3.64.
  - Test-code mutations: removing the host assertion survives P1 (growth 3.75/3.82 < 5, from the logged run); the `answers > 0` guard and multiple values: implementer's rows, consistent with my measurements (multiples sit between the 50-run tops 2.91 / 4.52 and P1's 4.85 / 7.08). scale-translate's `first.fullWall <= BUDGET_MS` guard: equivalent in outcome (an over-budget first measurement fails the budget assertion either way).
- Deviation (title keeps "within 20 s"): accepted; `scripts/test-time-budgets.json:122` uses the title as the budget id; the renamed literals test is referenced nowhere.
- Pre-merge gate (rebased tree): `npx vitest run packages/front` → 134 files, 8217 passed, exit 0 (load 21.6); `npx vitest run packages/translate` → 175 files, 3188 passed, exit 0 (load 16.7); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` → exit 0, "13019 tests judged, 0 over budget: OK"; tightest is the 10,000-literal test at 1.61 of budget (watch in the train's gate under load). No other check-step input changes (test-only diff).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 688 tasks valid (1 warning: tracker stale on the branch, by design). No generator output can change; R4: no regenerated artifacts listed.
- Acceptance status: planted regressions [x] and 50 solo runs [x] confirmed. GitHub `check` run: still open, the orchestrator/owner must push and dispatch (agents never push); record the run id before or at the train merge. `pnpm check` exits 0: the merge train's full gate (§9.1).
- baseline-only: n/a (no full gate run by the reviewer: merge train).
- Verdict: approved (train)
- train: ready

### 2026-12-13T09:55Z · wf64-train-1 · review → done (merge train §9.1)
- Boarded alone on train wf64-train-1 (`.git/tsl-train`: `main` `0ac733962`, branch head `17f6cccc8`). The branch was already based on `main` `0ac733962`, so the stack top is the branch head itself (no rebase needed, no conflict). R4: no regenerated artifact listed, nothing to regenerate.
- full gate: train wf64-train-1, `pnpm check` (detached worktree `../tsl-train-wf64-1` at `17f6cccc8`, load 7.3 at start, 10.4 at end) → exit 0, "run-check: all steps passed"; vitest 3 failed | 16112 passed (16115), the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests: baseline-only: yes. Step 68: "13019 tests judged, 0 over budget: OK", tightest 1.51 of budget (the 10,000-literal scale-sweep test).
- `main` did not move during the gate (`0ac733962` before and after).
- Still open, not the train's: the acceptance line "The tests pass in a `check` workflow run on GitHub — run id recorded" stays unticked; the reviewer approved (train) with it delegated to the orchestrator/owner (push + `gh workflow run check.yml`), which agents may not do.


### 2026-12-13 orchestrator: GitHub run recorded

- Check run 49095500850 (workflow_dispatch on tsl/T-P4-22-ci-check-green-r2 at 3a54b1390, based on main 9d33c1182 with this task merged) concluded success, 44 min, including both scale test files. The last open acceptance box is ticked.
