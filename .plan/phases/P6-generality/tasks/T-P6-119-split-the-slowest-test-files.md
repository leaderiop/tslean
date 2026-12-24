---
id: T-P6-119
title: "The longest test files no longer decide how long a full check takes"
phase: P6
lane: process
status: review
owner: wf138-impl-T-P6-119
claimed_at: 2026-12-24T03:09:47+01:00
size: M
priority: critical-path
depends_on: [T-P6-114, T-P6-115]
human_gate: null
touches:
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/verify-interrupt.test.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/report-wide.test.ts"
  - "packages/cli/test/support/report-run.ts"
  - "packages/cli/test/support/wide-child.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/oracle-native.test.ts"
  - "packages/translate/test/support/oracle-process.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/lower-panic-queries.test.ts"
  - "packages/front/test/lower-panic-classes.test.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "tests/longest-first-order.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-119 — The longest test files no longer decide how long a full check takes

> **Filed 2026-12-23 by the orchestrator** (second batch) after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
No single test file takes more than a small share of the vitest wall time, with every assertion kept.

## Why
Measured from the agent logs of waves wf132 to wf136 (87 agents, 57.0 agent-hours; each call is counted once, by its main command): full checks 14.2 h, targeted tests 9.4 h, whole package suites 8.9 h, waits for load 6.4 h, other waits 6.8 h, thinking and writing 4.4 h.

The tests of one file run one after the other, so the longest file is a lower bound of the phase. In the overloaded check of wf136-train-4: verify.test.ts 1,177 s, report.test.ts 1,043 s, oracle.test.ts 689 s, pipeline.test.ts 278 s, name-capture.test.ts 268 s.

Added 2026-12-23 by the orchestrator: `packages/front/test/lower-panic.test.ts` takes about 800 s in every run of the vitest phase, with 4 to 16 workers (measured by T-P6-115). It bounds what more workers can gain, so measure it first. T-P6-120 also lists this file: whoever claims second must not claim while the other is active. The file is planned to be replaced later by programme 2's PAN epic (T-PAN-02, a run-time fault sweep, `.tasks/reports/AR2-filing-plan.md`); until then this task only measures it, shares its per-fixture extraction among the tests that only read it, and shards it, with no assertion removed.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-TRK-02.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- T-TRK-02 (why the files are ordered as they are), `keptElaborations` in `verify.test.ts`

## Instructions
1. Measure each file alone on a quiet machine first; the numbers above come from an overloaded one. Drop files that are fast there.
2. Find why each is slow: repeated whole-corpus runs, repeated `lake build`, fixed waits. Remove the repetition first (share one run among the tests that only read it), then split what remains.

## Acceptance criteria
- [x] The full names of the tests before and after are listed and equal, or each change is explained
- [x] `npx vitest run` of each changed file → exit 0; wall times before and after, with the loads, in the handoff
- [x] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- Tests that share one `.lake` must not build at the same time.

## Out of scope
- Deleting coverage.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T04:57Z · wf138-impl-T-P6-119 · in-progress → review
- Did (repetition removed first, then split; no assertion removed):
  - `lower-panic`: the harness mapped the stack of every traced read, and of every read after a recurring fault, back to source positions, about 619,000 times in a sample run for about 6,000 distinct stacks. Each distinct raw stack is now mapped once (`keyOfCurrentRead`). In that sample a recurring fault went from 742 ms to 300 ms and a trace from 770 ms to 368 ms, and all 618,744 cached keys equalled the freshly mapped ones. The two T-P6-102 tests that faulted the same reads share one set of runs. The sweep is now `support/lower-panic-sweep.ts` plus four test files; `shardOf` gives each (target, query) pair to exactly one.
  - `name-capture`: each respelling was translated with the whole corpus. It is translated with the import closure of its module; the test now also asserts, for every module as it is and for its first respelling, that text and outcomes equal those of the whole corpus.
  - `verify` → `verify`, `verify-project`, `verify-interrupt`; `report` → `report`, `report-wide`; `oracle` → `oracle`, `oracle-native`. Moves only; shared helpers in `support/{verify-run,report-run,oracle-process}.ts`, whose hooks each file registers itself (`isolate: false` evaluates a support module once per worker).
  - `vitest.config.ts`: the new spawning files are classified, and `LONGEST_FIRST` with a sequencer starts the listed files first in their project. Without recorded durations (a fresh worktree, so every train) vitest goes by source size, and a sweep file of a few lines would start last.
  - `pipeline.test.ts` was dropped from the scope: 8 s alone (Instruction 1).
- Wall time of each file alone (1-minute load at start and end). The machine was never quiet, and the "after" runs mostly had the higher load:

  | Before | s | load | After | s | load |
  |---|---|---|---|---|---|
  | `lower-panic` | 525 | 16, 15 | `lower-panic` | 55 | 29, 22 |
  | | | | `lower-panic-queries` | 96 | 33, 29 |
  | | | | `lower-panic-classes` | 99 | 26, 33 |
  | | | | `lower-panic-fixtures` | 88 | 51, 26 |
  | `name-capture` | 202; 223 | 18, 24; 18, 32 | `name-capture` | 51 | 35, 27 |
  | `verify` | 169 | 23, 16 | `verify` | 105 | 26, 60 |
  | | | | `verify-project` | 111 | 60, 25 |
  | | | | `verify-interrupt` | 62 | 25, 64 |
  | `oracle` | 140; 98 warm | 24, 69; 16, 18 | `oracle` | 23 | 36, 32 |
  | | | | `oracle-native` | 76 | 32, 35 |
  | `report` | 220; 87 warm | 23, 52; 13, 16 | `report` | 46 | 64, 56 |
  | | | | `report-wide` | 66 | 56, 36 |

  The first `report` and `oracle` runs may include cold builds of the fresh worktree; compare with the warm ones. Part of `oracle`'s gain is the probe cache of T-P6-114.
- Acceptance:
  - Names, from the JSON reports: 531 tests before, 533 after. The 531 are identical (`diff`); the two new ones are "a read's key is the one its own stack gives, …" and "every file of the sweep declares its shard, …". `tests/longest-first-order.test.ts` adds 3.
  - `npx vitest run <file>` of each of the 12 files → exit 0 each (table)
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-119` → 20 paths, all inside
  - `TSL_CHECK_PROFILE=ci pnpm check` box: unticked, deferred to §9 step 5. My own single run (§7 exceptions (b) and (c)), `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → **exit 1**: vitest is the only step not ok; 18334 tests, 3 known failures and 3 unexpected (Flakes)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `check-lean-seam.mjs`, `check-extract-callers.mjs`, `check-translate-imports.mjs` → exit 0 each; `npx vitest run tests/longest-first-order.test.ts tests/vitest-projects.test.ts tests/stryker-lean-skip.test.ts tests/check-extract-callers.test.ts` → exit 0, 36 passed. The whole package suites were not run apart: the full check ran them all. No generator input changed.
- Tree: 2cd14e265eb6080dff2be21b2708166a4b097b8b (commit 64dbb5690, the tree of the full check; this entry only changes the task file); base 3416710ca
- Baseline-only: no (3 load flakes besides the 3 known failures)
- Flakes, all timing, 1-minute load 46 to 62 at two readings during the vitest phase (not sampled at each failure), each passed alone:
  - `expression-chain-depth.test.ts` "under the bound, and with the flat form off, …" and "a switch of fewer than 8 cases …": 30 s test timeout; the file alone → 20 passed, load 17.7 at the start
  - `scale-sweep.test.ts` "20,000 interfaces in one module …": host ratio 4.26, bound 4; alone → passed, load 17.4 (T-P6-122 is filed on this file's host bound)
- In the full check (8 workers): vitest phase 1246 s. The longest files were `lower-panic-queries` 317 s, `scale-sweep` 309 s, `lower-panic-fixtures` 293 s, `lower-panic-classes` 251 s, `panic-survivors` 246 s. The load differs from T-P6-115's runs (1396 s and 1567 s), so this is no measured speed-up of the phase.
- Probes (mutation → killing test), 23 distinct, 21 killed:
  - one key for all stacks; the hook not restored; the no-hook fallback removed; the sweep's own frames not skipped → "a read's key is the one its own stack gives"
  - traced keys altered → "the sweep's list of (target, adapter query) pairs …"
  - `shardOf` moves the budgeted queries; `pairsOf` drops a pair; `pairsOf` ignores the shard; a file declares another shard → "every file of the sweep declares its shard, …"
  - `sweepShard` declares nothing → `lower-panic-queries.test.ts` fails (no test in the suite)
  - the shared T-P6-102 runs with another filter, or with nothing faulted → "each read of the collection, faulted once"
  - closure without dependencies; closure with a function missing; respelling not applied in the closure → "over every TSIR golden of the corpus, and adversarially respelled"
  - sequencer not configured; base order only; base order dropped; rank inverted; unlisted files first; projects merged → `tests/longest-first-order.test.ts`
  - survivors, equivalent in results: two mutants that make the key cache never hit (every key is then mapped afresh: slower, same key)
  - the no-hook and budgeted-query mutants survived a first round; the tests were strengthened and both re-run, killed
- Regenerated artifacts: unchanged
- Evidence: commits 64dbb5690 and its parent
- Deviations: 1. Touches amended twice on `main` (the split files and supports; then `tests/longest-first-order.test.ts`, whose uncommitted first draft was written minutes before that amendment landed: its script had failed on a quoting error and committed nothing). 2. Under the full check's load a `lower-panic` shard still takes up to a quarter of the vitest phase; alone they take 55 to 99 s.
- Open: `scripts/check-steps/README.md` still says `lower-panic.test.ts` takes about 800 s (T-P6-118 holds that file). `scale-sweep`, `panic-survivors`, `analyze-lean-replay`, `internal-error-sweep` and `expression-chain-depth` are now among the longest files; not in this task's scope.
- Next: reviewer: the diff matches §7 exception (b), so §9 step 5 is solo. A new panic fixture and its `SWEEP` row now go into `support/lower-panic-sweep.ts`: T-P6-120, which lists `lower-panic.test.ts`, needs that path in its touches.
