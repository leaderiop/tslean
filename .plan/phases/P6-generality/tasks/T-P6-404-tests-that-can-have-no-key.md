---
id: T-P6-404
title: "36 test files can have no key and always run: give each its own processes, folders, clock and repository, so that its result can be reused"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-27T12:55Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean/helper-watch.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/drt/src/helper-watch.ts"
  - "packages/drt/test/helper-ends.test.ts"
  - "packages/drt/test/support/children.ts"
  - "packages/drt/test/support/stretch.ts"
  - "packages/drt/test/tsrunner.property.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/front/test/mutation-specs-effects-specs.test.ts"
  - "packages/front/test/specs-wiring.test.ts"
  - "scripts/check-steps/14-determinism.mjs"
  - "scripts/check-steps/71-census-freshness.mjs"
  - "scripts/lib/qadi-snapshot.mjs"
  - "scripts/record-tsir.mjs"
  - "tests/check-extract-callers.test.ts"
  - "tests/check-translate-imports.test.ts"
  - "tests/compare-outputs.test.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/qadi-snapshot.test.ts"
  - "tests/recorded-tsir-fresh.test.ts"
  - "tests/step-record.test.ts"
  - "tests/stryker-lean-skip.test.ts"
  - "tests/support/start-times.ts"
  - "tests/tsl-census-readonly.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-404 — The test files that can have no key

> **Filed 2026-12-27T12:55Z under PROTOCOL §16** by obj-O7, on the coordinator's order, from the measurements of T-P6-373 (`/home/yopu/.local/state/tslean-drafts/split-373/study.md`).

## Goal
A test file whose subject is not the machine depends on nothing but files, so T-P6-375 can reuse its result.

## Why
In the records of 9a0308ee4, 39 of 870 test files have no key: 1,734 s of 11,111 s, 15.6 % of the test time. The largest reason is "lists the processes of the machine".

## Read first
- `scripts/lib/test-record.mjs` of T-P6-375 (`readLog`): the reasons, and what the tracer sees. No file of that task is changed here.
- `packages/drt/src/helper-watch.ts` (T-P6-391): the watchdog that most of these files start.

## Instructions
1. For each file the reason, found in the log of the tracer and not guessed.
2. For each reason the smallest honest change. A test whose subject is the machine keeps no key: it is split off and small.
3. For each changed test the defect it exists for is planted and still caught, and a process of another worktree does not make it red.
4. The inputs of check-steps 71 and 14, from a trace of what each reads.

## Acceptance criteria
- [x] The handoff lists every file with its seconds, its reason, and what became of it
- [x] Files and seconds without a key, before and after, measured with the tracer of T-P6-375
- [x] For each changed test a planted defect that it catches, with the command
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `tests/generality-proofs-step.test.ts` and the builds of Lean (T-P6-403); the files of T-P6-375, its tests included.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T14:38Z · obj-O7 · claimed → review
- Did: 26 of the 39 files have a key now, three of them after one row each moved to a file of their own. The cause of the largest group was not a test: the watchdog of the helpers (T-P6-391) asked `ps -A` when a process ends, so every test that leaves a Lean helper alive listed the processes of the machine.

  | File (seconds of 9a0308ee4) | Reason | Now |
  | --- | --- | --- |
  | analyze-lean-replay 245.8, analyze 187.3, drt-zones 93.9, oracle-native 88.8, verify-interrupt 54.5, ts_lean_drt.steps 23.2, cli/drt 23.1, oracle-post-state 21.6, drt-class-member-kinds 20.5, cli/helper-ends 20.0, effect-data-channel 13.3, drt/helper-ends 13.1, oracle-process 9.4 | the watchdog lists all processes | key. It reads `/proc/<pid>/task/*/children` of its own tree, and `ps -A` only where there is no such file; the tests find their children with `childrenOf` |
  | tsrunner 154.5, tsrunner.property 38.2 | load and number of cores, for the bounds of time | key. The factor is measured: the slowest of three starts of a worker thread; floor 4 and cap 16 as before |
  | recorded-tsir-fresh 150.4, stryker-lean-skip 66.6 | the inner vitest writes `results.json` into the shared `node_modules` | key. The inner runs have `--cache=false` |
  | step-record 85.8, tsl-census-readonly 15.7 | git in a scratch folder finds the repository above it; ages by the clock | key. `GIT_CEILING_DIRECTORIES`; what is new is stamped by the clock the code reads |
  | specs-wiring 34.2, mutation-specs-effects-specs 28.6, qadi-snapshot 13.3 | ages by the clock (the last one also lists processes) | key, the same stamps, `childrenOf` |
  | compare-outputs 64.8 | `ps -eo`; ages by the clock; the start time of a process (`ps -o lstart` reads `/proc/stat`) | key. Its workers are the children of the process that forked them; no comparison of these tests cleans the store, and a new row tests the cleaning; a stand-in `ps` for the start time |
  | lean-toolchain 13.6, check-extract-callers 2.5, check-translate-imports 1.0 | one row each runs a gate over the repository (`git ls-files`) | key. The three rows are `tests/gates-on-the-repository.test.ts` (7 s, no key) |
  | heavy-queue 106.4 | load, memory pressure, start times, disk: `heavy.mjs` and `run-check.mjs` read them | split. The rows whose readings come from the test are `heavy-guards.test.ts` (key); what starts `heavy.mjs` stays, no key. Traced alone they took 40.7 and 80.0 s, so about 70 of the 106 s stay |
  | suite-record 52.1, load-flakes 31.1, run-check 21.3, run-check-known-failures 13.2, pipe-12 6.5, test-record, test-reuse | a whole check reads the disk and start times; files of T-P6-375 | no key; a line under O3 for after its merge |
  | check-slots 4.8 | start times are its subject | no key |
  | mutation-guard-census 6.6, check-plan 5.5, census-generality 2.3, mutation-scope 1.4 | they read the history or the index of this repository | no key; 16 s in all, a split would save less than it costs |

  `tests/hand-mutants.test.ts` came later (43 s, not in those records): the runner looks for the members of a process group in `/proc`, which is its subject. No key.
- Files and seconds without a key (the seconds of the records, 870 files, 11,111 s): **before 39 files, 1,734 s, 15.6 %; after 14 files, about 222 s, 2.0 %** (13 of the 39, and the new gates-on-the-repository; the 70 s of heavy-queue are by its share of two runs). With `hand-mutants`: 40 and 1,777 s, 15 and 265 s. Each "key" was measured with the tracer of T-P6-375 (branch at 9a0308ee4), clock moved, on this branch; no record was written. The runs shared the machine (load 50 to 120), so their own seconds are not used.
- Check-steps, from a full trace of each:
  - `71-census-freshness` opens front, tsir, `src`, the installed `effect` and `typescript`, qadi, and of `packages/cli` only what `step-record.mjs` imports (always in the hash). Its inputs hold front and tsir in place of all packages.
  - `14-determinism` (17 to 49 s, it always ran) opens `src`, `fixtures/apps`, five scripts, `effect`, `typescript` and qadi, and no package. It declares them, and throws under `EL_PARSER`, `QADI_SRC` and `QADI_PIN`. What both read of qadi is one function, `qadiInputs`.
- Acceptance:
  - Every changed test file passed in the run with the tracer, `tests/step-record.test.ts` with 137 rows and `heavy-queue` with `heavy-guards` with the same 101 titles as before (`vitest list`, compared).
  - `npx vitest run` of vitest-projects, spread-calls, helper-watch-copy, import-layers-translate, gates-on-the-repository → exit 0, 37 passed
  - `npx tsc -p packages/tsconfig.json --noEmit` → exit 0; `check-front-hygiene` → ok; `check-plan --touches-diff T-P6-404` → 28 paths, all inside
  - A process of another worktree: three strangers with the arguments of an output worker, a census worker and a helper ran beside helper-ends (both), qadi-snapshot and "leaves no process behind" of compare-outputs → 47 passed, and the strangers were alive at the end. A row in `drt/test/helper-ends` keeps this for the watchdog.
  - `pnpm check`: left to the sentinel
- Tree: e8500207db8fa662b847f3d04e0997892135f43b (before this entry); base 7a4fa3b31
- Baseline-only: no
- Probes: `node scripts/hand-mutants.mjs <list>`, a planted defect for each changed test.
  - Watchdog: 5 mutants (no `children`, wrong parent, no walk, never, no STOP), each 1 to 4 red rows.
  - Sweep that takes a new folder: red in specs-wiring, mutation-specs-effects-specs, tsl-census-readonly, qadi-snapshot. Export left after an interrupt: red in qadi-snapshot. Stale recording not reported: red in recorded-tsir-fresh. Store never cleaned, or cleaned of new files; a worker that outlives a killed parent: red in compare-outputs. Idle or load guard off: red in heavy-guards. Pressure of the machine not read: red in heavy-queue. A forbidden import or an elan path in a source: red in gates-on-the-repository, one row each.
  - Inputs: 14 mutants (each entry or refusal left out), 14 killed by step-record.
  - tsrunner: a call budget that never ends, and one 40 times too long: the tests time out in both, which the tool calls "not answered". They are red, by the limit of vitest and not by an assertion; the bounds in the file are the same as before.
  - stryker-lean-skip was changed only by the option `cache`; no defect was planted there.
- Regenerated artifacts: none. The watchdog is a shell text that runs after the program, so no TSIR or Lean text can change.
- Flakes: none
- Evidence: this branch
- Deviations: `tests/recorded-tsir-fresh` needed the option in `scripts/record-tsir.mjs` too.
- Open:
  - A green determinism step is reused for up to 7 days on the same inputs, so a difference that shows only now and then is met less often than with a run in every check. `TSL_CHECK_FRESH=1` runs it.
  - A stamp like `utimes(Date.now())` hides nothing on a machine with one clock. It is needed because T-P6-375 moves the clock of Node and not that of the file system.
- Next: review the watchdog first (`helper-watch.ts`, the only product code), then the inputs of the two check-steps.

### 2026-12-27T15:35Z · obj-O7-rev-404 · review: the code is approved, not merged yet
- Judged on ecbab99b5 merged with main ac6b0559a (no conflict). The merge waits for O5 with T-P6-352: `codeClosure` of `drt-mutation-key.mjs` finds both copies of `helper-watch.ts` from two of the three entries of the harness, so they are in the `shared` part of every DRT mutation key. Step 86 stays green, it only says that results are older.
- Watchdog: old and new against each other, the parent killed with SIGKILL 0 to 700 ms after the start (chains, own session, thread, TERM ignored, storms of forks), and real `verify` runs killed at seven moments between 0.7 and 25 s: nothing left by the new one. A descendant whose own parent ended before, outside the helper's group, is left by both; the comment says so now.
- Keys with main's tracer: 29 files measured, 28 have a key (`gates-on-the-repository` has none, on purpose); `prove`, with everything outside its list spoiled: 28 the same.
- Steps 14 and 71: no input is missing. Correction of the entry above: what `step-record.mjs` imports is not in the hash (only that file and the step are); no result depends on it. The daily run reaches the check-steps, since main's version of T-P6-375 (`dailyReason` in `run-check.mjs`).
- 15 mutants: 14 killed. "Only the children of the main thread" survived.
- Repaired here: a row for a child that another thread of the helper started (it kills that mutant), one line in the comment of both copies of `helper-watch.ts`.
- Next: the rebase onto main once O5 and T-P6-352 are in, then the gate of §9.2 and the merge.

### 2026-12-27T18:20Z · obj-O3-rev-409 · onto main, status done
- The verdict is that of obj-O7-rev-404. The only conflict was in the list of `vitest.config.ts`, where `tests/gate.test.ts` had come beside `tests/heavy-guards.test.ts`: both stay.
