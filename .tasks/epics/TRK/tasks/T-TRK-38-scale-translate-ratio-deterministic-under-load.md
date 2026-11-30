---
id: T-TRK-38
title: "scale-translate.test.ts linearIn gives the same verdict under load: the n / (n/2) wall-clock ratio stops crossing 3 on a loaded full check (3.41, 3.27) while a quadratic translator still fails"
phase: TRK
lane: evidence
status: in-progress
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
- [ ] M1 (a deliberately quadratic module-names path) is caught: the file fails, with the measured ratio in the handoff; M2 likewise for the locals case.
- [ ] `pnpm vitest run packages/translate/test/scale-translate.test.ts` alone, 200 runs → 200 green (a loop in the worktree; record the load average at start and end and the worst ratio seen per case).
- [ ] 3 full `pnpm check` runs in the worktree under load → no failure of this file in any of them; the load average of each run recorded (at least one at load 30 or more on this 32-core machine).
- [ ] `pnpm typecheck:packages` → exit 0.
- [ ] `node scripts/check-plan.mjs` exits 0.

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
