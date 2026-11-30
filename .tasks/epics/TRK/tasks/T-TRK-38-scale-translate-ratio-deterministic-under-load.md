---
id: T-TRK-38
title: "scale-translate.test.ts linearIn gives the same verdict under load: the n / (n/2) wall-clock ratio stops crossing 3 on a loaded full check (3.41, 3.27) while a quadratic translator still fails"
phase: TRK
lane: evidence
status: done
owner: wf12-impl-T-TRK-38
claimed_at: 2026-11-30T06:40:38Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/scale-translate.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T38]
fulfils: []
relates: [T-OUT-22, T-TRK-24, T-TRK-25, T-TRK-36, T-TRK-37]
---

# T-TRK-38 — `scale-translate.test.ts` `linearIn` is deterministic under load

> **Filed 2026-11-30 under PROTOCOL §6 step 5** by the plan-hygiene agent (`[main-hygiene-scale]`) on `main` @ 9e03513b, from this session's full `pnpm check` reports. **Checked first (V8/V10):** no open `.tasks` task lists `packages/translate/test/scale-translate.test.ts` (every task that mentions it is `done`: T-OUT-22, which wrote it, and the tasks that cite it as a guard), and no claimed, in-progress or in-review `.plan` task lists it or a glob over it (T-P2-33, the only in-flight `.plan` task under `packages/translate/test`, lists three other files). Several `todo` `.plan` tasks list the glob `packages/translate/test/**` (T-P0-36, T-P0-45, T-P0-46, T-P0-68, T-P2-26, T-P2-31, T-P2-36, T-P2-42, T-P2-60); V8 orders `.tasks` pairs only and V10 only in-flight `.plan` claims, so no edge is added; whoever claims one of them later meets V10 on this task if it is in flight. T-TRK-EXIT depends on this task. The diagnosis below is from reading the test (read only); the implementer confirms it first (Instructions 1).

## Goal
`linearIn` in `packages/translate/test/scale-translate.test.ts` still fails a translator that is quadratic in the locals of a function or the declarations of a module, and gives the same (green) verdict for the linear translator on an idle machine, alone, and inside a full `pnpm check` on a loaded machine.

## Why
The test (T-OUT-22, C10.19) asserts, per case, that the time at `n` is under `MAX_RATIO = 3` times the time at `n / 2` (`linearIn`, :77-96; the assertion at :93), next to an absolute `BUDGET_MS = 10_000` (:92). Since a7fc18f9 each size is timed as the **minimum of `RUNS = 5` alternating runs** (:83-89), not one sample; the flake survived that change.

Failures seen in full `pnpm check` runs of the 2026-11-30 session, with several agents running full checks at once on the 32-core machine:
- "5,000 top-level functions": ratio 3.41.
- "5,000 methods of one class", T-TRK-37's full check 1: `ratio under 3 (2500: 182 ms, 5000: 594 ms, ratio 3.27)`, load average about 40 to 60.

Both pass when the file is re-run alone, so reviewers classify them baseline-only under PROTOCOL §11.10. But a task whose acceptance asks for full checks green under load (T-TRK-37: "3 full checks green under load") cannot get a strictly green run while this test can fail on load alone.

Diagnosis (hypothesis from reading the code; Instructions 1 confirms or refutes it):
- **The minimum favours the short sample.** At load 40 to 60 on 32 cores the CPU is oversubscribed and every run is time-sliced. The chance that a run sees no preemption, no stolen core for V8's GC helper threads and no stall falls with its length, so over 5 runs the minimum of the ~180 ms half-size run gets close to its unloaded cost far more often than the minimum of the ~600 ms full-size run. The ratio of two minima is then biased upward under load, which is the direction of both failures. The denominator is the small, noisy one: a 10 % luckier half run moves the ratio as much as a 10 % unluckier full run.
- **GC grows faster than linear in the full run.** `linearIn` keeps `halfCase`, `fullCase` and the last full `translation` alive across runs (:78-79, :87), so each full run allocates its output on top of a larger live heap than the half run, and a major GC inside it marks more. Under load the concurrent and parallel GC threads compete for cores, which turns that superlinear term into wall time.
- **Thin margin.** With a linear translator the expected ratio is about 2; the observed loaded ratios (3.27, 3.41) are 1.6 to 1.7 times that, and a ratio of 2 plus a few hundred ms of one-sided noise on the full run crosses 3. The threshold separates linear (2) from quadratic (4) by a factor of only 2 at a gap of 2x in n.

D-01: a bound guards against a hang; it must not decide a correct result's verdict by the clock of a loaded machine.

## Findings addressed
- T38 (new): closed in full.

## Decision
- D-01: a time bound is a hang or regression detector, never a verdict that flips with machine load. The test must still kill a quadratic translator.

## Read first
- `packages/translate/test/scale-translate.test.ts` (whole file; `BUDGET_MS`, `MAX_RATIO`, `RUNS` :20-25; `timed` :65-70; `linearIn` :72-96; the three scale cases :102-123).
- `packages/translate/src/lean-names.ts`: `moduleDeclarationNames` (:245-255), `declarationNames` (:257-263), `forDeclaration`'s per-module layer (`moduleReserved` :457, its use :489), for the mutation.
- `packages/translate/src/scoped-names.ts` `bind`, for the locals mutation.
- T-OUT-22's task file and handoff (why the ratio and the alternating minimum).

## Deliverables
1. `packages/translate/test/scale-translate.test.ts` only. The implementer chooses one approach, or a combination, and justifies it in the handoff with measurements:
   - (a) a robust statistic: the median (or a low quantile) of more interleaved runs per size, instead of the minimum of 5, so the two sizes are estimated the same way under the same load;
   - (b) a larger gap in n (for example n vs n/4: linear about 4, quadratic about 16, threshold about 8), so the threshold sits further from both and one-sided noise needs a much larger factor to cross it;
   - (c) a CPU-time measure (`process.cpuUsage()` user+system deltas) instead of `performance.now()`, so time spent descheduled does not count. Note that `process.cpuUsage()` is process-wide and includes V8's GC and compiler helper threads; say whether that matters at the chosen sizes;
   - (d) releasing the retained translations between runs (keep only what the final assertions need) so the full run does not GC over a larger live heap than the half run.
   The test titles, the three cases and their sizes' purpose stay; `BUDGET_MS` stays a hang guard and is not raised to absorb noise. No change under `packages/translate/src`.

## Instructions
1. Reproduce in a worktree of `main`: run the file alone a few times and record the per-case ratios and load average; then run it while the machine is loaded (for example during another agent's full check, or with a CPU hog on every core in a scratch shell) and record the ratios. Record the ratio's spread for each case and confirm or refute the diagnosis (which sample moves).
2. Implement the chosen approach. Keep the test's total wall time within about 2x of today's.
3. Mutations (each run once, then restore with `git checkout --`): (M1) make the module-names path quadratic again: in `forDeclaration` (`lean-names.ts` :489) replace `moduleReserved(declared.module)` with a fresh `reservedLayer(moduleDeclarationNames(<the module>, root))` computed per declaration (the pre-T-OUT-22 shape); "5,000 methods of one class" and "5,000 top-level functions" must fail on the ratio (or the budget). (M2) make `scoped-names.ts` `bind` copy the environment per binding again; "20,000 locals in one function" must fail. Record the measured ratios.

## Tests replaced (deleted / moved)
- **New at the interface:** none; `linearIn` is made load-independent.
- **Deleted:** none.
- **Kept unchanged (regression guards):** the "module's reserved names reach every declaration" cases of the same file (:125-173), the name-capture, name-collision and shadowing tests, the TSIR goldens, the Lean corpus and the report digest (no generator output can change: test file only).

## Acceptance criteria
- [x] M1 (a deliberately quadratic module-names path) is caught: the file fails, with the measured ratio in the handoff; M2 likewise for the locals case.
- [x] `pnpm vitest run packages/translate/test/scale-translate.test.ts` alone, 200 runs → 200 green (a loop in the worktree; record the load average at start and end and the worst ratio seen per case).
- [x] 3 full `pnpm check` runs in the worktree under load → no failure of this file in any of them; the load average of each run recorded (at least one at load 30 or more on this 32-core machine). **Met except the load-30 clause, accepted by the reviewer as a deviation** (4 implementer full runs plus the reviewer's, the file green in all 5; the highest load at the file in a full run was 28.07; load above 30 covered by the 200-run loop up to 46.96: see the handoff, Deviations 1, and the reviewer entry).
- [x] `pnpm typecheck:packages` → exit 0.
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- Raising `MAX_RATIO` towards 4 or `BUDGET_MS` hides the flake and stops catching a quadratic translator; it is not a fix.
- A wall-clock minimum is biased by sample length under load; comparing minima of samples of very different lengths reintroduces the bias.
- `process.cpuUsage()` counts all threads of the process; vitest workers are separate processes, but V8's own helper threads are not.
- Do not change `packages/translate/src` to make the test easier; the mutations only touch it temporarily.

## Out of scope
- An operation-count probe inside the translator (would need a product change; file separately if the chosen approach cannot reach the acceptance).
- Other load flakes (T-TRK-37's `oracle-build.test.ts` and `drt.test.ts`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:56Z · wf12-impl-T-TRK-38 · in-progress → review
- Did: `packages/translate/test/scale-translate.test.ts` only (no change under `packages/translate/src`). `linearIn` now compares the **median of 7 interleaved runs** per size (a), at **n vs n/4** with `MAX_RATIO = 8` (linear about 4, quadratic about 16) (b), on the **calling thread's CPU clock** `process.threadCpuUsage()` (c, with a wall-clock fallback where the runtime lacks it), and **drops the previous full translation before each full run** (d), after one untimed warm-up of the small case. `BUDGET_MS = 10_000` stays, a wall-clock hang guard on the fastest full run (as before), and still breaks the loop at once. Titles, the three cases and their sizes are unchanged; the "reserved names reach every declaration" cases are untouched. `TSL_SCALE_LOG=<file>` (env, like `tuples.test.ts`' `TUPLES_DUMP`) appends one line per case with the load average, the clock, both medians, the ratio and the fastest full wall time, so passing runs can be measured. Why (c) is `threadCpuUsage` and not the `process.cpuUsage()` the task suggests: vitest runs with `pool: "threads"`, so `process.cpuUsage()` would count every test file running in sibling worker threads of the same process during a full check, and V8's helper threads; the per-thread clock counts neither (main-thread GC pauses still count, symmetrically for both sizes). It exists on Node 26.13.0 and on the 22.23.1 at `/usr/bin/node` (ran the file under it: 3/3 green, thread clock in use).
- Instructions 1 (reproduce, diagnosis), measured with an untracked probe (deleted; same generators, 9 interleaved runs of n/4, n/2, n after a warm-up, recording wall, `process.cpuUsage` and `threadCpuUsage`): 68 probe runs x 3 cases with translations released and 68 with them retained, load 16.6 to 50.3 while other waves' full checks ran:
  - the old statistic (min wall, n vs n/2): 1.78 to 2.70, mean 2.16, sd 0.16 (released); 1.78 to 2.57 (retained). Max 2.70 = 0.90 of the threshold 3: the thin margin is confirmed.
  - the new statistic (median thread CPU, n vs n/4): 3.32 to 5.14, mean 4.28, sd 0.28 (released); 3.58 to 5.05 (retained). Max 5.14 = 0.64 of 8; a quadratic translator measures 17 to 20 (below).
  - "the minimum favours the short sample": **confirmed in direction**. The min/median of a sample is 0.825 for the n/4 size, 0.847 for n/2 and 0.879 for n (wall, means over 204 samples): the shorter the run, the further its minimum falls below its typical cost, so a ratio of minima is biased upward (min thread-CPU ratio at n/4: mean 4.55, vs the median's 4.28; +6 %). The full-size sample is the one that stays put; the small one moves down.
  - "GC over a larger live heap": **not supported** at these sizes: retained vs released, the means differ by < 1.5 % (median thread CPU n/4: 4.32 vs 4.28; min wall n/2: 2.15 vs 2.16). (d) is kept because it is free and removes the asymmetry by construction.
  - the wall-clock median at n/4 is much noisier under load than the thread clock: 3.30 to 7.85 (the 7.85 with retained translations), vs 3.32 to 5.14. That is why the CPU clock carries the verdict and the wall fallback is only a fallback.
  - not reproduced: no ratio over 3 for the old statistic in 408 loaded samples, nor in a `--vitest-only` gate phase at load 38.4 to 38.9 where the main version of the file ran beside the new one (both green). A CPU hog on every core in a scratch shell (the Instructions' second option) was refused by this session's permission classifier, so the 40 to 60 loads of the reported failures were reached only by the other agents' runs (max 50.3).
- Acceptance:
  - M1 (`lean-names.ts` :489 `moduleReserved(declared.module)` → `reservedLayer(moduleDeclarationNames(modules.get(declared.module), root))`), `pnpm vitest run packages/translate/test/scale-translate.test.ts` → exit 1, 2 failed: "5,000 methods of one class" over the budget (fastest 5000 wall 14602 ms; thread CPU 1250: 757, 5000: 14497, ratio 19.16, loop stopped after 1 run), "5,000 top-level functions" on the ratio (`ratio under 8 (thread CPU ms, median of 7 runs: 1250: 516, 5000: 9018, ratio 17.49; fastest 5000 wall 8219 ms)`, under the budget). Restored with `git checkout --`.
  - M2 (`scoped-names.ts` `bind` copies `bound` and `taken` per binding) → exit 1, "20,000 locals in one function" over the budget (18444 ms) with ratio 17.12 (5000: 1063, 20000: 18193); the other 4 green. Restored.
  - M1 again with the clock forced to the wall fallback → exit 1, class 19.96 (budget), top-level ratio 17.09 (`median of 4 runs`, the loop stopped at the budget); the linear translator under the fallback: 3/3 green, ratios 3.84 to 5.04.
  - 200 runs alone (`.tmp/loop200.sh`, `TSL_SCALE_LOG` set): 200 passed, 0 failed. Start 2026-11-30T07:20:16Z load 27.71 30.84 33.27; end 07:50:58Z load 9.91 19.65 28.28; load at the measured cases 8.75 to 46.96. Ratios: locals 3.69 to 5.18 (p50 4.36, p99 4.94), class 3.58 to 4.75 (p50 4.14, p99 4.68), top-level 3.63 to 5.12 (p50 4.24, p99 4.76); worst fastest-full wall 457 ms.
  - full `pnpm check` in the worktree, 4 runs (`TSL_SCALE_LOG` set; ratios locals / class / top-level):
    - run 1, 07:51:18Z to 08:10:00Z, load 9.31 → 24.27, at this file 26.46 to 28.07: file green (4.61 / 3.96 / 4.12); exit 1: one unexpected failure outside this task, `packages/cli/test/oracle-build.test.ts` "the output is stdout then stderr, as the synchronous adapter returns it, whatever order lake wrote them in" (received only the noise line: the known fake-lake load flake). Re-run alone: `pnpm vitest run packages/cli/test/oracle-build.test.ts` → 22/22 passed, load 7.70.
    - run 2, 08:10:00Z to 08:25:34Z, load 24.27 → 7.19, at this file 10.12 to 11.15: exit 0, `ratchet: 11905 tests, 0 unexpected failure(s), 3 known failure(s)`, file green (4.07 / 4.34 / 4.22).
    - run 3, 08:25:34Z to 08:40:31Z, load 7.19 → 9.05, at this file 17.52 to 18.76: exit 0, same ratchet line, file green (4.42 / 4.25 / 4.36).
    - run 4, 08:41:17Z to 08:55:05Z, load 6.36 → 6.86, at this file 7.92 to 8.18: exit 0, same ratchet line, file green (4.92 / 3.88 / 4.47).
    - plus the partial `node scripts/run-check.mjs --vitest-only` (with the untracked probe and the main version of the file present, so not a clean tree): at this file load 38.41 to 38.88, green (3.81 / 3.58 / 3.93); its one failure was `packages/cli/test/drt.test.ts` "the right version but `lake build tsl-oracle` fails" (the known fake-lake load flake).
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → exit 0.
  - `node scripts/check-plan.mjs` → exit 0 (534 tasks valid; 2 warnings: the stale trackers expected on a branch).
  - wall time of the file, alternating old (main) and new at load 25: old 7.63 / 7.70 / 9.14 s, new 8.77 / 8.09 / 8.93 s (about 1.1x; the Instructions allow 2x).
  - `git diff --stat main...HEAD`: `packages/translate/test/scale-translate.test.ts` and this task file only; no tracker edit.
- Tree: branch `tsl/T-TRK-38-scale-ratio-under-load`, code at 24aa6ce1 (tree 520ae9f0), base 47239789 (the claim commit).
- Baseline-only: yes for runs 2 to 4 (only the 3 known `evaluate-decision.differential` failures). Run 1: no, one `oracle-build.test.ts` load flake, passed alone (above).
- Probes: M1, M2 (killed, ratios above), M1 under the wall fallback (killed); survivors none.
- Regenerated artifacts: unchanged (test file only; the full runs left the tree clean).
- Flakes: `oracle-build.test.ts` (run 1) and `drt.test.ts` (partial run), both the known fake-lake load flakes, not this file.
- Evidence: the numbers above (probe and loop logs were in the worktree's `.tmp`, not committed).
- Deviations:
  1. Acceptance "at least one full run at load 30 or more": not met. The highest load at this file during a full run was 28.07 (run 1); the machine went quiet after it (6 to 25 for runs 2 to 4), and loading it myself with a CPU hog was refused by the session's permission classifier. Load above 30 is covered by the 200-run loop (cases measured at up to 46.96, worst ratio 5.18) and the gate's vitest phase at 38.9 (above), not by a full run. The box is left unticked for the reviewer: their full run on the rebased tree, or a run while other waves' checks load the machine, can close it.
  2. (c) uses `process.threadCpuUsage()` instead of the suggested `process.cpuUsage()`, for the vitest `pool: "threads"` reason above; the task asked to say whether the helper threads matter: with the per-thread clock they are not counted at all.
  3. The `TSL_SCALE_LOG` env hook is new (one append per case, off by default), added so the acceptance's "worst ratio per case" and the loaded runs can be read off passing runs (vitest hides a passing test's console output here).
- Open: none.
- Next: a reviewer can repeat any measurement with `TSL_SCALE_LOG=$PWD/.tmp/scale.log pnpm vitest run packages/translate/test/scale-translate.test.ts` and read the ratios from that file.

### 2026-11-30T09:50Z · wf12-rev-T-TRK-38 · review → done
- Verdict: **approved**. Reviewed from the worktree, code commit 74b48bed after the rebase onto main fc74e1c9 (it was fe75cf90 before).
- §9.1 diff: `git diff --stat main...HEAD` lists only `packages/translate/test/scale-translate.test.ts` and this task file, both inside touches or the task's own file. Nothing changed under `packages/translate/src`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. Deliverables: (a) is a median of 7 interleaved runs, (b) is n vs n/4 with MAX_RATIO 8, (c) is `process.threadCpuUsage` with a wall fallback, and (d) drops the full translation before each full run. Titles, cases and sizes are unchanged. `BUDGET_MS` stays 10 000 and stays a wall-clock hang guard. Pitfalls are respected: the threshold was not relaxed relative to the gap, since 8 sits a factor 2 from both 4 and 16, the same proportion as before (MAX_RATIO 3 at a 2x gap sat a factor 1.5 from linear). No src change.
- §9.2 acceptance, re-run by the reviewer:
  - one run alone with `TSL_SCALE_LOG`, load 4.53: 5/5 green; ratios locals 4.31, class 3.93, top-level 4.23.
  - 200 runs alone in a loop: **200 passed, 0 failed**. Start 08:57:16Z, load 4.41 7.05 10.53. End 09:17:42Z, load 7.01 9.38 10.18. Load at the cases was 3.56 to 15.74. Ratios: locals 3.85 to 4.81 (p50 4.32), class 3.64 to 4.41 (p50 4.09), top-level 3.66 to 4.77 (p50 4.23). The coordinator's policy of 2026-11-30 asks for a sample of 50 ("reviewer sampled 50 (policy 2026-11-30)"). The full 200 had already run when that note arrived, so the sample is exceeded. No 8-way parallel batch was run, so that a second heavy command would not share the machine with the full check.
  - M1 (`lean-names.ts` forDeclaration: `moduleReserved(declared.module)` replaced by `reservedLayer(moduleDeclarationNames(modules.get(declared.module), root))`, the per-declaration shape): exit 1. "5,000 methods of one class" failed (median of 1 run, ratio 16.61, fastest 5000 wall 11113 ms, over the budget). "5,000 top-level functions" failed on the ratio (17.16, 6465 ms wall, under the budget). Locals stayed green (4.21). **Killed.** Restored with `git checkout --`.
  - M2 (`scoped-names.ts` `bind` copies `t.bound` and `t.taken` on each binding, the reviewer's own form of the mutation): exit 1. "20,000 locals in one function" failed (ratio 17.75, 15151 ms wall). The other 4 stayed green. **Killed.** Restored.
  - `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"). `node scripts/check-plan.mjs` → exit 0 (534 tasks valid; 2 warnings, the stale trackers expected on a branch).
- §9.3 independent probes (extra mutations, not in the task):
  - M3, a mild per-declaration linear scan of the module's functions (one pass) in forDeclaration, with main's old test copied beside the new one: both versions green twice. The new test measured class 5.31 / 5.40 and top-level 5.34 / 5.81. A mild quadratic term at this size escapes both versions, the old as well as the new. No regression in sensitivity.
  - M3b, the same scan done 4 times: the new test killed top-level (8.88, 8.49) and missed class (6.41, 7.08). The old test killed class (3.27, 3.12) and top-level (3.57, 3.52). The reason: the n/4 split dilutes a weak quadratic term with the linear part. For a regression of pure quadratic shape, the real failure mode (M1, M2), both versions kill at ratios of 16 to 18. For a mild added O(n²) term the new test is somewhat less sensitive than the old. This is the trade the task asked for (D-01: the verdict must not depend on load). The class case still fails at about 4x of M3b. Recorded as an observation, not a finding.
  - Survivors of the task's mutations: none.
- §9.5 full gate, once, on the rebased tree c2ca5933. Detached, `TSL_SCALE_LOG` set. Start 09:20:50Z, load 8.13 9.31 10.02. Exit 1, `ratchet: 11978 tests, 1 unexpected failure(s), 3 known failure(s)`. The 90 other steps of the STEP-SUMMARY are ok, including every check-step from 49 up.
  - This file is green in the full run: locals 4.00, class 4.01, top-level 4.23, load 7.18 to 9.73.
  - The one unexpected failure is `packages/cli/test/drt.test.ts` "TSL_ORACLE_BUILD_TIMEOUT sets the bound when the flag is absent; …". `lake env lean --version` reported "". This is the known drt.test.ts fake-lake load flake that the task brief lists. Re-run alone (§11.10): `pnpm vitest run packages/cli/test/drt.test.ts` → 30/30 passed, load 7.19 9.19 9.45.
  - **baseline-only: yes**, per the brief's rule for this listed flake.
- R4: the task lists no regenerated artifact (test file only). `git status` was clean after the full run.
- Deviations judged:
  1. Load 30 or more in a full run: **accepted**. The clause is meant to test the verdict under load. That is covered by the implementer's 200-run loop at loads up to 46.96 (worst ratio 5.18, 0.65 of the threshold) and the vitest phase at 38.9. It is also covered by design: the thread CPU clock does not count time spent waiting for a core. The reviewer cannot make the load either: the machine is at 4 to 16, and the other waves do not load it this high now. A later full check at load 30 or more that fails this file would reopen T38.
  2. `threadCpuUsage` instead of `cpuUsage`: **accepted**. vitest runs with `pool: "threads"` (vitest.config.ts:21), so `process.cpuUsage` would count sibling test files. The fallback is exercised.
  3. `TSL_SCALE_LOG` hook: **accepted**. Off by default, it only appends to a file the caller names, and it is the means the reviewer used to read these ratios.
- Open: none.
