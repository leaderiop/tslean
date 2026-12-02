---
id: T-P6-39
title: "extract-internal-error.test.ts fails in the full run (vi.mock not applied): make it independent of file order under isolate:false"
phase: P6
lane: process
status: done
owner: wf33-impl-T-P6-39
claimed_at: "2026-12-02T00:37:59Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/commands/extract.ts"
  - "packages/cli/test/extract-internal-error.test.ts"
  - "packages/cli/test/pipeline.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-39 — the internal-error test of `extract` holds in any file order

> **Found by:** T-P6-29's reviewer (wf30, 2026-12-01): in a full `pnpm check`, 5 tests of `packages/cli/test/extract-internal-error.test.ts` (T-P6-34) failed with "expected 0 to be 1"; the file passes alone and in `npx vitest run packages/cli`.

## Goal

Find the root cause and remove it; no retry, no skip. The likely cause is a module-level `vi.mock` that is not applied because another file in the same worker already imported the mocked module (`isolate: false`). The clean fix is a test that does not depend on module-cache state: inject the failure through a seam the CLI already has, or spawn the CLI with an env-controlled fault (then classify it in `SPAWNING_TESTS`), or `vi.resetModules()` plus a dynamic import, whichever states the behaviour most directly.

## Instructions

1. Reproduce: run the cli project the way `pnpm check` does (same pool and `isolate`) with a file that imports the mocked module first; show the failure.
2. Fix the test so it does not depend on order. If a `src` seam is needed, amend `touches` (§6.3) and keep the change minimal and production-neutral.
3. Prove it: the reproduction from step 1 passes; 20 runs of the cli project with `--sequence.shuffle` pass.

## Acceptance criteria

- [x] the step-1 reproduction fails on main and passes on the branch (cite both)
- [x] `npx vitest run packages/cli --sequence.shuffle` × 20 green
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- From T-P6-29's review (non-blocking finding 2).

### 2026-12-02T00:45Z · wf33-impl-T-P6-39 · claimed → in-progress
- Touches amended (§6.3): `packages/cli/src/commands/extract.ts`, for an explicit extractor seam on `runExtract` (the shape of `runVerify(argv, deps)` and `runReport(argv, combine)`), so the test injects the failure instead of relying on `vi.mock` reaching a module cache another file of the same worker may already have filled. No other claimed/in-progress/review task touches that file (checked on main at claim time).
- Touches amended again (§6.3): `packages/cli/test/pipeline.test.ts`. Its structural test "every command that extracts imports extractTypeValid from pipeline/extract.ts" found users by the literal text `extractTypeValid(`; the seam's default `(deps.extract ?? extractTypeValid)(…)` no longer matched (shuffle seed 1 run: `expected [ 'commands/analyze.ts', …(2) ] to deeply equal [ … (3) ]`). The detector now counts any reference outside import declarations (comments stripped), a strict superset of calls, so the gate is broadened, not weakened; the expected user list is unchanged. No claimed/in-progress/review task touches that file.

### 2026-12-02T03:20Z · wf33-impl-T-P6-39 · in-progress → review
- Root cause (confirmed): `vitest.config.ts` runs every project with `isolate: false`, so a worker's module cache is shared across files. When `project-outside-root.test.ts` (it imports `commands/extract.ts` and `pipeline/extract.ts`) runs first in a worker, `commands/extract.ts` is already bound to the real `extractTypeValid`; the module-level `vi.mock("../src/pipeline/extract.ts")` of the later file then never reaches `runExtract`, and the 5 tests that injected a failure saw the real extraction (exit 0/1 instead of 1/2: "expected +0 to be 1").
- Did: no mock, no retry, no skip. `runExtract(argv, deps: ExtractDeps = {})` with `ExtractDeps { extract?: typeof extractTypeValid }` (default the pipeline's `extractTypeValid`; the shape of `runVerify(argv, deps)` / `runReport(argv, combine)`); production-neutral (`main.ts` calls `run(rest)`, the default applies). The test injects `throwing(e)` / `returning(r)` extractors and gains one test pinning the seam's call contract (the extractor receives the tsconfig relative to the project directory, and that directory). `pipeline.test.ts`'s structural test found extractor users by the text `extractTypeValid(`, which the seam's default no longer contains; it now counts every non-comment mention (a strict superset; the expected user list is unchanged).
- Acceptance:
  - Reproduction (step 1), the cli files the way `pnpm check` runs them (unit project, `pool: threads`, `isolate: false`), one worker so both files share a cache, order fixed by seed: `TSL_VITEST_SERIAL=1 npx vitest run --project unit --sequence.shuffle --sequence.seed 3 packages/cli/test/project-outside-root.test.ts packages/cli/test/extract-internal-error.test.ts`
    - on main's content (worktree at f8211ad1, before any src/test change): `Tests 5 failed | 15 passed (20)`, the 5 injected-failure tests, `AssertionError: expected +0 to be 1` (seeds 1, 2, 4, 5, 6 passed: the other order).
    - on the branch (445f595d): `Tests 21 passed (21)`; seeds 1-6 all pass.
  - `npx vitest run packages/cli --sequence.shuffle --sequence.seed $i` for i = 1..20 (seeds recorded for replay; script `.tmp/shuffle20.sh`, run on 7ea3dc4f): 19 × `Tests 852 passed (852)` exit 0; seed 15 had 1 failure outside this task, `drt-gate.test.ts > … a request that never answers is div? (outside) …` (`expected 'fail' to be 'pass'`), a timeout-driven test, at load 52.17 56.66 45.22. Per §11.10: re-run alone → `1 passed | 42 skipped` (load 19.83); seed 15 re-run in full → `852 passed (852)` exit 0 (load 17.58). So 20/20 seeds green.
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff touches no scripts/**, package.json, lockfile, lake files, schema.ts or vitest.config.*).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → `603 tasks valid` exit 0 (warnings: stale tracker on a branch by design; the T-P2-70/T-P3-10 overlap on spec/README.md, not mine); no generator's output can change (no TSIR, Lean, digest or census input touched).
- Pre-review gate: whole cli suite on the final tree (445f595d): `npx vitest run packages/cli --sequence.shuffle --sequence.seed 21` → `Test Files 28 passed (28)`, `Tests 852 passed (852)`, exit 0. Check-step whose input the diff can change: `85-extract-callers` (one module, node -e import/run) → `check-extract-callers: ok (1217 source files outside packages/front, 8 allowlisted)` exit 0. No other check-step input changes (no refusal codes, extraction outcomes, TSIR, translator output or Lean).
- Implementer mutations (each applied, killing test shown, reverted):
  - seam ignored (`(extractTypeValid)(…)`) → 6 tests of `extract-internal-error.test.ts` fail (plain Error ×2, TypeError, seam contract, non-Error throw, injected ProjectRefused).
  - default dropped (`(deps.extract!)(…)`) → `a real loader refusal (TSL-E005) still exits 2 …` and `the output-directory refusal (staleTsirFiles) stays exit 2` fail.
  - arguments swapped to the extractor → `the injected extractor receives what the real one would …` fails.
  - user detector back to call-only (`/\bextractTypeValid\(/`) → `pipeline.test.ts > every command that extracts imports extractTypeValid from pipeline/extract.ts` fails (also seen as the seed-1 failure on 723137a3 before the detector change).
  - an earlier draft stripped import declarations before matching; removing that strip survived (equivalent: every file that imports the name also uses it), so the strip was deleted instead (445f595d).
- Scope: `git diff --stat main...HEAD` → the task file, `packages/cli/src/commands/extract.ts`, `packages/cli/test/extract-internal-error.test.ts`, `packages/cli/test/pipeline.test.ts`; all in touches (two amended, entry above). No tracker edits on the branch. No new spawning test file (classification unchanged: `extract-internal-error.test.ts` stays in `unit`, it spawns nothing).
- Open: none.

### 2026-12-02T05:10Z · wf33-rev-T-P6-39 · review → review (approved (train))
- Step 1 (diff): 3 source/test files + the task file, all in `touches` (two §6.3 amendments, justified: `commands/extract.ts` carries the seam the Goal names; `pipeline.test.ts`'s call-only detector would miss the seam's default reference). No tracker diff (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty). Production-neutral: the only caller of `run` is `main.ts:46 entry.run(rest)` (one argument, default `{}`); `scale-bound`/`project-outside-root` tests call `runExtract(argv)` unchanged. No `vi.mock` remains in `packages/cli/test`. The detector widening is a superset (calls ⊂ mentions), expected list unchanged: accepted. Fixed seeds instead of random for the 20 runs: accepted (replayable, still shuffled).
- Step 2 (acceptance, re-run by the reviewer):
  - reproduction `TSL_VITEST_SERIAL=1 npx vitest run --project unit --sequence.shuffle --sequence.seed <s> packages/cli/test/project-outside-root.test.ts packages/cli/test/extract-internal-error.test.ts`: main's 3 files checked out in the worktree → seed 3 `5 failed`, `AssertionError: expected +0 to be 1`; seed 1 `20 passed`. Branch → seeds 1–6 each `Tests 21 passed (21)`.
  - extra probe, 3 files sharing one worker (+ `scale-bound.test.ts`, another `runExtract` importer), seeds 1–8 → each `Tests 31 passed (31)`.
  - `npx vitest run packages/cli --sequence.shuffle --sequence.seed <s>` for s = 1001..1020 (seeds disjoint from the implementer's, on the rebased tree, xargs -P2): 20/20 exit 0, each `Tests 852 passed (852)` (load 1-min 7.1–18.0).
  - `pnpm check` exits 0: left to the merge train (§9.1), not a solo exception (no §7 (a)/(b) path, not an exit task, priority normal).
- Step 3 (reviewer mutations, independent of the implementer's list):
  - seam ignored by a conditional (`(deps.extract ? extractTypeValid : extractTypeValid)`) → 6 tests of `extract-internal-error.test.ts` fail.
  - second argument `repoRoot` → `tsconfigPath` → `the injected extractor receives what the real one would …` and `a real loader refusal (TSL-E005) …` fail.
  - test mutation: the ProjectRefused test injects via `returning` instead of `throwing` → `an injected ProjectRefused still exits 2 …` fails.
  - test mutation: detector without comment stripping → `every command that extracts imports extractTypeValid …` fails (`corpus.ts` names it only in comments: 5 users vs 4). Survivors: none.
- Step 4/5 (rebased onto main f9c7ed59; main's new commits touch no `packages/cli` file; R4: no regenerated artifact listed, nothing to regenerate). Pre-merge gate on the rebased tree: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → `605 tasks valid (2 warning(s))` exit 0; check-step `85-extract-callers` (node -e import/run) → `check-extract-callers: ok (1217 source files outside packages/front, 8 allowlisted)` exit 0; `npx vitest run packages/cli` → `Test Files 28 passed (28)`, `Tests 852 passed (852)`, exit 0 (load 12.00).
- baseline-only: n/a (no full gate run by the reviewer; the train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-02T05:45Z · wf33-train-2 · review → done
- Train wf33-train-2 (§9.1), carrying T-P6-39 alone. Boarded at branch head 6bf8f4de on main 85cc17a1; stacked by cherry-pick onto main 85cc17a1 in a detached worktree, applied cleanly (branch head now fbecbc94 + this entry). R4: no regenerated artifact listed, nothing regenerated.
- full gate: train wf33-train-2, `pnpm check` exit 0 on fbecbc94 (`run-check: all steps passed`; vitest `Tests 3 failed | 13015 passed (13018)`, the 3 failures are the known `evaluate-decision.differential` baseline; baseline-only: yes; `extract-internal-error.test.ts` green in the full run). Load at end 8.98 23.89 35.76 (peak 1-min ~98 during the run, no flake seen).
- main did not move during the gate (85cc17a1 before and after).
