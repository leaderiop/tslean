---
id: T-P2-161
title: "Killer-first vitest sequencer for mutation runs only (D-20, optional lever): cheapest and smallest test files first, admitted only on identical mutant statuses; dropped, not forced, if order dependence breaks identity"
phase: P2
lane: process
status: blocked
owner: wf89-impl-T-P2-161
claimed_at: "2026-12-16T02:45:51Z"
size: S
priority: normal
depends_on: [T-P2-159]
human_gate: null
touches:
  - "stryker.config.vitest.mjs"
  - "tests/mutation-killer-first-sequencer*.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-161 — Killer-first vitest sequencer for mutation runs

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) decision 4 (optional lever, after T-P2-159); same gate as T-P2-160: [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) decision 13's identical-status pattern. **If `isolate: false` order dependence breaks status identity, this task is dropped, not forced.**

## Goal

In a mutation run only (never in `pnpm check` or a normal vitest run), the vitest sequencer orders test files so that the files most likely to kill a mutant cheaply run first (cheapest and smallest files first), so bail stops each killed mutant sooner, with every mutant status unchanged.

## Why

D-20 facts: in T-P2-151's report killed mutants ran a median of 3 tests (p90 22) against a median coverage of 92; bail makes killed mutants cheap, so ordering cheap killers first cuts the killed-mutant share of cost further. Judge's estimate: with calibration and T-P2-160, the remaining 7 area surveys go from about 200 to 280 down to about 125 to 220 worker-h.

## Read first

- D-20 decisions 4 and 5, Open risks; D-15 decision 13; T-P2-103's handoff (identical-status comparison).
- `stryker.config.vitest.mjs` (`isolate`, the per-package run config); vitest's `sequence.sequencer` option.
- `mutation-ledger:jobs/T-P2-151-survey-1/manifest.json` (commit `ee7bf9f12c9fe00a14972d0885e8a93b694cd277`, report sha256 `e924ab14a8be939c43b0c3efbc16f349676ea936700251d1096faff8c96d5c65`).

## Deliverables

1. A sequencer active only in the mutation-run config of `stryker.config.vitest.mjs`, ordering files by a committed, deterministic key (for example measured file time from the dry run, then size, then path).
2. Tests in `tests/mutation-killer-first-sequencer*.test.ts`: the order is deterministic; the sequencer is absent from the normal vitest config.
3. The equivalence evidence in the handoff.

## Instructions

1. Build an equivalence commit E = `ee7bf9f12c9f` plus only this task's config diff. Ask the orchestrator for a runner survey job at E with T-P2-151's scope (`packages/front/src/trust.ts`, `packages/front/src/lower/visited-set.ts`), stop line about 15 machine-h. No agent starts Stryker.
2. Compare with report `e924ab14…` mutant by mutant. A single status difference: do not tune the order to pass; record the differing mutants and the order-dependent tests they expose in the handoff, and set the task `dropped` (D-20 decision 4). Order-dependent tests found this way are filed as separate test-hygiene tasks (§6 step 5).
3. Cite the job's measured worker-h against T-P2-151's 10.4 worker-h.

## Acceptance criteria

- [ ] the runner equivalence job at E reports statuses identical to report `e924ab14a8be…` for all 610 mutants (cite the job id, E, the report sha256, the comparison command and result), or the task is `dropped` with the differing mutants recorded
- [ ] the job's measured worker-h is cited against 10.4 (no threshold: the gate is identity)
- [ ] `npx vitest run tests/mutation-killer-first-sequencer*.test.ts` green; the normal vitest config is unchanged (`git diff main...HEAD -- vitest.config.ts` empty)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Under `isolate: false` a file order change can expose order-dependent tests (D-20 Open risks); identity is the only admission criterion.
- Do not change which tests run, the threshold, `timeoutMS` or `timeoutFactor` (D-20 Rejected).

## Out of scope

- Excluding heavy or integration test files (rejected by D-20); the runner (T-P2-159); the front harness (T-P2-160).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 · plan-editor-d20 · created
- Filed from [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) decision 4 (owner-delegated agent panel, 2026-12-16): optional, after T-P2-159.

### 2026-12-16T03:30Z · wf89-impl-T-P2-161 · in-progress → blocked (waiting on runner equivalence job T-P2-161-equiv-1)
- Did: claimed (`272ebb845`); worktree `../tsl-T-P2-161`, branch `tsl/T-P2-161-mutation-killer-first-sequencer`. Started no Stryker-class process (§14, D-16, D-20).
  - `stryker.config.vitest.mjs` (`7a15dd418`): `killerFirstOrder(files)` sorts the test specifications by vitest group order, project name (as BaseSequencer), then **file size in bytes ascending, then module path (code-unit order)**: a function of the committed tree, independent of run history (vitest's default is failed-first then slowest-first from the in-memory results of earlier runs of the same worker). `KillerFirstSequencer extends BaseSequencer` overrides only `sort`. `mutationOrderOf(env)` adds `sequence.sequencer` **only when `STRYKER_MUTATOR_WORKER` is set** (Stryker sets it in each test-runner child, `@stryker-mutator/core` `child-proxy/child-process-proxy.js`); `configOf` spreads it. Outside a Stryker worker the mutation config is unchanged, so check-step 68 (which times the same suites through this config inside `pnpm check`) and hand runs keep vitest's order (goal: never in `pnpm check` or a normal vitest run). No test, threshold, `timeoutMS` or `timeoutFactor` changes (D-20 Rejected).
  - `e8af48f8c`: `processStarts` returns `{ starter, probe }` (was `{ spawn, probe }`): the key name `spawn` matched the rule (d) text detector of `tests/vitest-projects.test.ts`, so any test importing the mutation config was flagged as spawning (a false positive; the config starts no process). Internal only (no other reader of the key; `tests/stryker-lean-skip.test.ts` green below). Without it the new non-spawning test would need a `SPAWNING_TESTS` entry, contradicting acceptance 3 (`vitest.config.ts` unchanged).
  - `tests/mutation-killer-first-sequencer.test.ts` (11 tests, about 1.5 s, starts no child process; nested in-process `createVitest` uses worker threads): order by size then path; determinism over 4 input permutations; input not mutated; group/project precedence; the sequencer's `sort`; `mutationOrderOf` with and without the variable (worker id `"0"` included); `configOf` for tsir/front/translate carries the sequencer only in a Stryker worker; `vitest.config.ts` has no sequencer at the root or in any project; and an in-process vitest run with Stryker's per-mutant options (`maxWorkers: 1`, `maxConcurrency: 1`, `isolate: false`, `bail: 1`) over a small failing file and a large passing one: killer-first runs only the killer (bail cancels the large file's test), vitest's default order runs the large file first. 20 parallel solo runs of that describe (`-t "vitest runs the files"`, xargs -P8, load about 15) → 20/20 exit 0.
- Equivalence commit **E = `584d14801990df511be75d81830eb3cf0bc9cfef`** (local ref `tsl/T-P2-161-equivalence-E`, built with plumbing): parent `ee7bf9f12c9fe00a14972d0885e8a93b694cd277`, changes only `stryker.config.vitest.mjs`, with exactly the branch's diff (`diff <(git diff ee7bf9f12c9f E -- stryker.config.vitest.mjs) <(git diff main HEAD -- stryker.config.vitest.mjs)` empty after the header). The Stryker configs, `stryker.config.skip.json`, `package.json` and `pnpm-lock.yaml` are identical at `ee7bf9f12c9f` and `main` (vitest 5.0.1, the patched `@stryker-mutator/vitest-runner@10.1.1`).
- Runner job requested (§5-locked `plan(jobs)` commit on main, the T-P2-153 precedent `6e07dad22`): `{"id":"T-P2-161-equiv-1","kind":"survey","package":"front","commit":"584d14801990df511be75d81830eb3cf0bc9cfef","requester":"T-P2-161","stopLine":15,"scope":["packages/front/src/trust.ts","packages/front/src/lower/visited-set.ts"]}` (T-P2-151's scope, stop line 15 machine-h per instruction 1; `jobProblem` → null; E is in the object store).
- Early signal (not the gate): the whole front mutation-run suite in killer-first order in one worker, `TSL_STRYKER_PACKAGE=front STRYKER_MUTATOR_WORKER=0 npx vitest run --config stryker.config.vitest.mjs --maxWorkers 1 --bail 0` → exit 0, 151 files, 8424 passed, 46 skipped (1012 s, load 16-29): no file-order dependence in an unmutated single-worker run.
- Comparison for the resumer (instruction 2): statuses keyed by `file|mutatorName|start-end|replacement` from `git show mutation-ledger:jobs/<id>/report.json.gz` (gunzip, Stryker report `files[*].mutants[*]`), job `T-P2-151-survey-1` vs `T-P2-161-equiv-1`; the reference's `sha256(report.json.gz)` must print `e924ab14a8be939c43b0c3efbc16f349676ea936700251d1096faff8c96d5c65` (self-comparison checked: 610 mutants, 0 differing). Then cite the job manifest's measured worker-h against 10.4. A single difference: record the mutants and the order-dependent tests, set `dropped`, file test-hygiene tasks (D-20 decision 4); never tune the order.
- Pre-review gate (§7): the diff touches no `packages/<pkg>/` file.
  - `npx vitest run tests/vitest-projects.test.ts tests/mutation-killer-first-sequencer.test.ts packages/front/test/constant-alias-name.test.ts packages/front/test/literal-alias-text.test.ts packages/front/test/mutation-specs-effects-specs.test.ts packages/translate/test/constant-alias-name.test.ts packages/translate/test/literal-alias-text.test.ts packages/translate/test/mutation-expr-s04.test.ts packages/translate/test/mutation-expr-s08.test.ts tests/stryker-lean-skip.test.ts` (every test that imports or names the mutation config) → exit 0, 10 files, 106 tests (load 24.1). Before `e8af48f8c` the same run failed only rule (d) on the new file (above).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` (its input is this config) → exit 0, `68-test-time-budget ok` (tsir 2063 tests 3.9 s, front 8325 tests 465.5 s at load1 25.9, translate within budget; 610.7 s).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (warnings only: the branch's stale tracker by design, V11 globs and active overlaps of other tasks); `node scripts/check-plan.mjs --touches-diff T-P2-161` → `3 changed path(s), all inside its touches on main`. No generator output can change (no TSIR, corpus, digest, census input).
- Implementer mutations (each applied alone to `stryker.config.vitest.mjs`, the new test file run, restored; `mutation -> killing test`):
  - env guard inverted (`=== undefined` → `!== undefined`) -> `mutationOrderOf: the sequencer under Stryker…`, `configOf: … in a Stryker worker only`, `killer-first: the small failing file runs first…`
  - size key removed -> `runs the smallest file first…`, `is deterministic…`, `keeps vitest's group order…`; size inverted (`b - a`) -> the same three
  - path tie-break removed (`return 0`) or inverted -> `runs the smallest file first and breaks a size tie by path`, `is deterministic…`, `the sequencer's sort is killerFirstOrder`
  - group-order line removed -> `keeps vitest's group order and project order ahead of the key`; project-name line removed -> the same
  - `sort` override removed -> `the sequencer's sort is killerFirstOrder`, `killer-first: the small failing file runs first…`
  - `...mutationOrderOf()` removed from `configOf` -> `configOf: … in a Stryker worker only`
  - survivor, equivalent on reachable inputs: `=== undefined` → `!env[…]` (differs only for an empty string; Stryker's worker ids are non-empty). An earlier survivor (relative vs absolute path as the tie key) was removed by simplifying the key to the module path (same order for files under one root).
- Acceptance: [ ] identical statuses for all 610 mutants at E — pending `T-P2-161-equiv-1`; [ ] measured worker-h vs 10.4 — pending the same record; [x] `npx vitest run tests/mutation-killer-first-sequencer*.test.ts` → exit 0, 11 passed, and `git diff main...HEAD -- vitest.config.ts` → empty; [ ] `pnpm check` exits 0 — deferred to §9 step 5 (no §7 exception: the diff touches no `scripts/**`, `package.json`, lockfile, `vitest.config.*`).
- Unblocking condition: `T-P2-161-equiv-1` publishes (or aborts) on `mutation-ledger`; then compare, cite worker-h, and move to `review` or `dropped`.
