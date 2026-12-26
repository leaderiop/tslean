---
id: T-P6-379
title: "The callers of the unsound programs leave no state in a module, so false-theorems and unsound-programs pass in one worker"
phase: P6
lane: translate
status: done
owner: wf200-impl-T-P6-379
claimed_at: 2026-12-26T20:11Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/fixtures/unsound-programs/outside/callers.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/false-theorems.test.ts"
  - "packages/translate/test/support/unsound-programs.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-379 — the callers of the unsound programs leave no state behind

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf194-rev-T-P6-315, whose gate went red on it. It is a defect of `main`, and it can turn the sentinel red.

## Goal
Each caller of an unsound program gives the same answer however often, and in whatever order, the programs run in one process.

## Why
Vitest runs with `isolate: false`, so two test files of one worker share the modules that `import()` loaded. The caller of `z1.ts#zn` writes 5 in the module's object `ro` during the `await` and leaves it there. The first run answers 5, the second 0. When `false-theorems.test.ts` runs in the worker that ran `unsound-programs.test.ts`, it fails:

```
await_module_object (z1.ts#zn called): the claim is not false in Node. Node: {"int":"0"}. Lean: {"int":"0"}
```

Reproduce: `npx vitest run --maxWorkers=1 packages/translate/test/false-theorems.test.ts packages/translate/test/unsound-programs.test.ts` → 2 failed. Each file alone passes.

## Instructions
1. Look at every program that keeps state in its module, not only `zn`. Either each run gets modules of its own, or each caller puts back what it changed. Prefer the one that no later caller can forget.
2. Add a row that runs the callers twice in one process and compares the answers.

## Acceptance criteria
- [x] the command above → exit 0, red before the change
- [x] a row runs every caller twice and gets the same answers, red before the change
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T20:25Z · wf200-impl-T-P6-379 · in-progress → review
- Did: each run of a program in Node has modules of its own. `inNode(path, call)` of `support/unsound-programs.ts` clears the module registry, loads the module at `path` and calls it; the runs take turns, since two that load at once would share modules again. `callsOf(path)` gives the calls of `outside/callers.ts` with a `node` that goes through `inNode`, so a new caller cannot forget it and no caller puts anything back. Both test files and the controls of the false theorems use them. `outside/callers.ts` did not have to change.
- State found: `zn` was one of several. Without the clearing, a second pass also changes the closed runs h12mod, h12let, readCfg, readTab and readCfgN, and the call of readTab from outside.
- Acceptance:
  - `npx vitest run --maxWorkers=1 packages/translate/test/false-theorems.test.ts packages/translate/test/unsound-programs.test.ts` → before the change exit 1 (2 failed, 25 passed, the message of the task); after it exit 0 (29 passed), run on the commit
  - the row "each program and each caller gives the same answer when all of them run again, in the other order" compares all 551 runs; red without the clearing (mutant 1)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-379` exit 0; `npx vitest run tests/unsound-programs-open-tasks.test.ts tests/vitest-projects.test.ts tests/suite-record.test.ts` exit 0 (77 passed); the two files with `name-capture.test.ts` in one worker exit 0 (61 passed). No generator reads a changed file.
- Tree: 7497c737b5749151fb7180f6b54d6393b87c040e (code commit 327e73b95); base 8bfc77cef
- Baseline-only: no full check run (§9.2)
- Probes: 5 mutants, 5 killed, each by `unsound-programs.test.ts`. (1) no `vi.resetModules()` → the row of the second pass; (2) the runs do not take turns → the same row; (3) `callsOf` calls the `node` of the list it loaded → the same row; (4) `last = run`, so a run that rejects stops the later ones → "a run whose outcome is no value of the model is an error, and the runs after it take place"; (5) no `catch` around a module that throws while it loads → the file fails in `beforeAll`.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commit 327e73b95
- Deviations: 1. the scan for other test files that share a fixture with state was only a search for a top-level `let` in the fixtures, not for every constant object; none it found is run by two test files.
- Open: none
- Next: `vi.resetModules()` clears the whole registry of the worker, so a later test file of that worker evaluates its packages again. The pair took 67 s before, and 54 s and 84 s after (1-minute load about 49 at the last one, not recorded at the others), so the cost of that was not measured.

### 2026-12-26T21:35Z · wf200-rev-T-P6-379 · review → done (approved, §9.2)
- Diff: four files, all inside `touches` on `main`; no tracker change. The rule is general: every run goes through `inNode`, and `callsOf` hides the raw `node` of a caller.
- Acceptance: `npx vitest run --maxWorkers=1 packages/translate/test/false-theorems.test.ts packages/translate/test/unsound-programs.test.ts` → with `packages` of 8bfc77cef exit 1 (2 failed, 25 passed); on the branch exit 0 (29 passed).
- Mutants of the reviewer, 10. Killed at once, 8: reset only before the first run; no turns; `callsOf` runs another index; `callsOf` runs the list it loaded; a closed run calls the listed module; a rejected run stops the later ones; no reset; the controls of the theorems run another control. Survived, 2, each now killed by a row the reviewer added to `unsound-programs.test.ts`:
  - the reset after the load instead of before it → "a run does not start from what a direct import of the module left"
  - the functions of a module that throws while it loads are dropped without a word → "each function of a module that throws while it loads is a run that throws"
- Pre-merge gate, on the tree rebased onto ca09745a7: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4665 passed (record 6b50a9a1f1a3b592); static steps of §9.2 → exit 3 (their pass); guards → exit 0, 271 passed; the fixed list with `unsound-programs-open-tasks` and `suite-record` → exit 0, 397 passed; the two files with `name-capture` in one worker → exit 0, 63 passed; check-step 89 → exit 0; typecheck, front hygiene, `check-plan`, `--touches-diff` → exit 0.
- `main` moved (T-P6-364, 365, 296). Run again on ae3eb0611: typecheck, hygiene, `check-plan`, `--touches-diff` → exit 0; static steps → exit 3; the two files with `recorded-tsir`, `convert` and `convert-parity-end-to-end` in one worker → exit 0, 265 passed; guards, `vitest-projects` and `unsound-programs-open-tasks` → exit 1, 281 passed, 1 failed (below). The whole translate suite was not run again. cce7c6089 after it changes one front test only.
- Red on `main` alone, not this task's: `tests/unsound-programs-open-tasks.test.ts` "the list names open tasks only" fails at cce7c6089 too. T-P6-296 is done, and `expected-failures.json` still lists `h27.ts#h27a2` under it. T-P6-296 moved that case (`Object.assign`) to T-P6-241, so the key has to become T-P6-241.
- Deviations: (1) the narrow scan for other stateful fixtures is accepted: the goal names the unsound programs only. (2) No measured cost of the cleared registry: accepted, the suite took 401 s at a load of 56 to 63.
- Baseline-only: no full check run (§9.2)
- Regenerated artifacts: none listed, R4 does not apply
