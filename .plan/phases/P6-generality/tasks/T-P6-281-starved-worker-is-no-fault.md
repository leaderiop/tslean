---
id: T-P6-281
title: "The DRT gate reports a machine that gives the worker no processor time as a fault of the program: a false divergence"
phase: P6
lane: drt
status: done
owner: wf190-impl-T-P6-281
claimed_at: 2026-12-26T07:35Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/drt/test/tsrunner.fixtures.ts"
  - "packages/drt/test/starved-worker.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/smt/src/replay-target.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/replay-rules.test.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/replay-target.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-407
---

# T-P6-281 — a starved worker is no fault of the module

> **Filed 2026-12-26 by the orchestrator**, from a red full check of `main` (25f579eb6, 05:54). A gate that reports a divergence where the translation is right.

## Goal
The runner blames a module for blocking its worker only when the module used the time.

## Why
Check-step 80 failed with

> DIVERGENCE v:apps/volume-quote.ts#bulkTotal [fault] flaky, 1 case(s), first #38: the module left a runner fault: "the module's own pending timer or request blocked the worker for more than 1100 ms while the runner waited for it after a call returned"

on a machine at a 1-minute load of 70 to 100. `bulkTotal` awaits and sets no timer. The replay (`--seed 1592606800 --cases 200 --only v:apps/volume-quote.ts#bulkTotal`) and the whole step, alone on the same commit, pass with 0 divergences.

`tsrunner.ts#armTimer` measures the settle (`settleMs + SETTLE_SLACK_MS`) and the call budget by a `setTimeout` of the parent, that is by the clock on the wall. A worker that the system does not schedule for that long looks the same as one whose module loops.

## Read first
- `packages/drt/src/tsrunner.ts`: `armTimer`, `fault`, `recordSettleFault`; the contract of `settleMs` in `RunnerOptions`
- `spec/components/009-drt-encoding.md`: what a timeout and a fault mean for a report

## Instructions
1. Red first: a worker that gets no processor time in the settle, and in a call (inject the clock and the reading; do not load the machine in a test).
2. When a deadline passes, ask how much processor time the worker used since the call or the settle started (`worker.cpuUsage()` is there in Node 26.13, which this machine runs; `package.json` admits Node from 22.12, so say what happens where it is missing). A worker that used the budget is at fault. One that did not gets more time.
3. A module can block without using the processor (`Atomics.wait`): keep a longer limit on the wall clock that ends every wait. Say in the report which of the two limits was reached; a run that ends at the second is a harness error, not a divergence of the module.
4. A DRT report stays deterministic: the texts do not hold a measured time.

## Acceptance criteria
- [x] `npx vitest run packages/drt/test/tsrunner.test.ts` → exit 0, the new rows red before the fix
- [x] A module that loops for ever and one whose timer blocks the worker are reported as before
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The limits of the test files (T-P6-282 is about when a run starts).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T11:01Z · wf190-impl-T-P6-281 · in-progress → review
- Did: took the task over from wf187 (its wave ended with the reboot of 10:24). The uncommitted edit of `tsrunner.ts` was its hand mutant "run phase not begun"; it is dropped. The rule: when a budget has passed by the clock on the wall, the runner asks what the worker was given (`Worker.cpuUsage`, plus the time its event loop waited, of which a gap of more than 20 ms without processor time counts 20) and gives it the rest. 60 s beyond the budget (`patienceMs`) a second limit ends the wait: `runner: starved` for a call, a `TsFault` with `undecided` for a settle. `run.ts` reports both as `harness`, never as a divergence. This session: (1) one beat for the life of the worker in place of one per async call, and a timer of its own for the patience (`tsrunner.ts`); (2) the neighbouring form in SMT replay: an undecided settle was copied into the replay's faults of the module; it is now a `harness` finding (`packages/cli/src/replay-target.ts`, `packages/smt/src/{replay-target,reify}.ts`); (3) rows for the mutants that survived wf187's set; (4) EL-COMP-009 1.35, EL-COMP-010 1.12, `spec/README.md` 1.409 (CCR-EL-407).
- Acceptance:
  - `npx vitest run` of `packages/drt/test/{tsrunner,tsrunner.property,starved-worker,effect,probe}.test.ts packages/smt/test/replay-rules.test.ts packages/cli/test/replay-target.test.ts tests/vitest-projects.test.ts` → exit 0, 8 files, 331 tests.
  - The new rows of `tsrunner.test.ts` on the runner of `main`: 15 failed, 6 passed (the 6 state what must stay as before).
  - `npx vitest run` of `packages/cli/test/{analyze-lean-replay,analyze,drt}.test.ts packages/drt/test/{run,effect-gate}.test.ts tests/*guard*.test.ts` → exit 0, 13 files, 325 tests.
  - `tsrunner.test.ts` with `cpuUsage` and `threadCpuUsage` removed (a preload that imitates a Node before 24.6; no such Node is installed here) → exit 0, 141 passed, 15 skipped.
  - `run-check.mjs --step 80-lake-oracle 80-drt-pr` → all steps passed, 27604 cases, `drt: PASS`.
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-281`, `check-registries`, `check-links`, `check-ccr` → exit 0. The static steps of §9.2 rule 3 without 74 and 77 (no translator or corpus input changed) → exit 3, the pass of a partial run.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Tree: 228443733c908a91cde896cb54f31823468e1c70 (before this entry); base 83a7855ab
- Baseline-only: no full check was run
- Probes: 52 distinct hand mutants: a set of 50, then, after the last two simplifications of `tsrunner.ts` (below), 8 of which 2 are new, on the final code. The other 41 of the first set that were killed were not run again after those simplifications. All are killed but the following. Killed among others: cap of a gap removed → "a chain is not cut by a stall"; processor time not credited → "counted in full"; old mark kept → "counted once"; settle phase not begun, mark or `given` not reset → "the settle starts from nothing"; judge always / never blames → "three times its budget" / "counted in full"; stale answer judged and no turn after the reading → "a reply that waits behind a stalled host's timers"; no patience timer → "ends at the second limit"; check timer not cleared → "leaves no timer"; patience dropped in the lane, the probe, the Effect probe, the re-run, the confirmation → `starved-worker.test.ts`; undecided kept, dropped or reported as a fault → `starved-worker`, `replay-target`, `replay-rules`. Survivor, equivalent: the floor of 10 ms between two questions (it only limits how often the runner asks). Two more survivors were redundant code and are gone: the credit in the settle loop, the check of the phase in `after`.
- A module that really blocks, tried by hand with a budget of 400 ms, in both isolations: a regular expression that backtracks, a sort, `JSON.parse` in a loop, an endless chain of microtasks, of `setImmediate` → `timeout`, 400 ms, each.
- Regenerated artifacts: unchanged
- Flakes: one row of mine failed at a 1-minute load of about 60 to 80 (its patience of 300 ms was too short for a loop of 3000 ms); it has 5000 ms now and passed at a load of 80.
- Evidence: commits of this branch
- Deviations: (1) estimate miss: the touches grew by a second and a third package (SMT replay has the same defect). (2) Instruction 1 asks to inject the clock; the rows park the worker with `Atomics.wait`, which is a worker without processor time on any machine and needs no seam in the runner.
- Open: T-P6-292 (filed): the V8 of Node 26.13 does not stop some loops of a worker (`JSON.parse` of a large text, after about 4 s), so the process never ends. It is on `main` without this task. Such a worker answers no question either: with the default budget the call now ends as `starved` after the patience, a `harness` failure, where it was `timeout/ok`; the gate fails in both cases. The oracle's own timeouts stay on the wall clock: they are `outside`, never a divergence (EL-COMP-009 §8.5).
- Next: a review can start at `givenMs`, `judge` and `giveUp` of `tsrunner.ts` and at `beginPhase` and `credit` of the worker.

### 2026-12-26T13:18Z · wf190-rev-T-P6-281 · review → done, approved
- Diff: inside the touches on `main` (`--touches-diff` exit 0), no tracker edit. The rule is general: the call, the settle in both isolations, the Effect runner, the re-run, the confirmation, the probe and SMT replay all go through one deadline. Deviations accepted: the second and third package share the defect; `Atomics.wait` is a worker without processor time on any machine.
- Found and closed by the reviewer (test rows only, no change of `src`):
  - "a second run joining a pending head does not restart the head's clock" failed in my first run of the task tests (1-minute load 43): it assumed a loop times out within 1.4 of its budget on the wall, which this task makes false on a loaded machine. It passed 50/50 alone, so it would have been a load flake. It now joins a call every third of the budget until the head is done. Mutant "a join arms the timer again" → killed by it.
  - "a timer that spins during the settle" bounded the elapsed time the same way; it now pins the text (`settleMs` + 1000 ms) and half of the call budget. Mutant "slack 3000" → killed.
  - Three survivors of my mutants have a row: both clocks added up → "a beat counts the processor time or the wait, whichever is more, never both"; a failed reading blames the call → "a reading that fails says nothing about the call"; the settle watched under the phase of the run → "a settle is charged from its own start".
- Mutations: 27 of my own (22 in `tsrunner.ts`, 3 in `run.ts`, 1 in `packages/smt`, 1 in `packages/cli`), 24 killed at first, 27 with the new rows. Reviewer sampled 50 runs of the new rows and of the join row, 8 in parallel at a load of about 50: 50 passed (policy 2026-11-30).
- Without the two readings (a preload that imitates a Node before 24.6): `tsrunner.test.ts` → exit 0, 141 passed, 18 skipped.
- Pre-merge gate (§9.2) at d8885c3c4, on `main` 413c2a36a, each exit 0: `typecheck:packages`, front hygiene, `check-plan`, registries, links, ccr, the source guards, the eight named test files, the digest of the corpus report, `--step 80-lake-oracle 80-drt-pr`, the whole suites of `packages/drt`, `packages/smt`, `packages/cli` through `heavy.mjs`; the static steps of rule 3 → exit 3, their pass. An earlier start of the gate ran on a tree whose rebase had stopped at a conflict; it was thrown away and does not count.
- Rebase: `spec/README.md` conflicted (append-only); all entries kept, this task's is 1.414 (the implementer's entry above says 1.409). After the gate `main` moved to 5f9affe4a (T-P6-331, T-P6-300, T-P6-228: nothing in the three packages of this task). Run again at 1a76989b5 on that base: the cheap gates, the guards, the eight test files, the digest, step 80 and four test files of the task (`tsrunner`, `starved-worker`, `replay-rules`, `replay-target`) → exit 0 each; the static steps → exit 3, their pass. The three whole suites were not run again.
- Regenerated artifacts: unchanged. Full check: deferred to the sentinel (§9.2). Baseline-only: no full check was run.
- Open: T-P6-292, as filed.
