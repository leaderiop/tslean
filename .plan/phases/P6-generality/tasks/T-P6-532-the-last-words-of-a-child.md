---
id: T-P6-532
title: "What a child process said is read whole before it is judged, and one test file checks the repository once"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-28T16:56Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/specs-wiring.test.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/drt/test/helper-ends.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/effect-gate-corpus.test.ts"
  - "packages/cli/src/commands/drt.ts"
  - "scripts/hand-mutants.mjs"
  - "scripts/lib/output-baseline.mjs"
  - "scripts/lib/drt-mutant-run.mjs"
  - "scripts/lib/last-words.mjs"
  - "tests/drt-mutation-key.test.ts"
  - "tests/last-words.test.ts"
  - "tests/drt-mutation-fresh.test.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "vitest.config.ts"
  - "features/step-definitions/DrtSteps.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/memory-scope.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-532 — The last words of a child

> **Filed 2026-12-28T16:56Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3. Two of the six red rows in the full check of 41d47a934.

## Goal
No test and no script judges the output of a child process before all of it has been read. `tests/drt-mutation-fresh.test.ts` stays well below its limit of time.

## Why
- Node promises with `exit` only that the process has ended. What it wrote can still be in the pipe; only `close` says that all was read. `spawnHost` in `specs-wiring.test.ts` resolves on `exit` and the row reads the output at once.
- `drt-mutation-fresh.test.ts` makes the check of the whole committed report twice, once by the function and once by the check step that calls the same function in the same way: 38.6 s in that run, with a limit of 30.

## Instructions
1. `close` in place of `exit` wherever the output is read from a pipe and the end is what is waited for. Places that wait for the end alone, or whose child has no pipe, stay.
2. Where something that the child started can keep the pipe open, the wait after the end has a bound.
3. The repository is checked once, by the step; the row about the report and the row about the step both read that run.

## Acceptance criteria
- [x] A child whose output is still in the pipe when it has ended is read whole (test)
- [x] Each changed test file → exit 0
- [x] Both rows of `drt-mutation-fresh` say what they said, with one check of the repository
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T17:03Z · obj-O2 · claimed → review
- Did: branch `tsl/T-P6-532-last-words`, f6282b8cf. `close` for `exit` where a piped output is read after the end: `spawnHost` (specs-wiring), `parent` in both `helper-ends`, two fake oracles, the shards of `drt --jobs` (the reason in "shard … exited with"). New `scripts/lib/last-words.mjs` (`whenRead`: `close`, or 2 s after the exit when something left behind has the pipe) for `hand-mutants`, `output-baseline`, `drt-mutant-run`. `drt-mutation-fresh`: one run of check-step 86 serves both rows.
- Acceptance: tests/last-words, vitest-projects, drt-mutation-fresh, three hand-mutants files, compare-outputs → 164 passed; specs-wiring, both helper-ends, drt-gate, effect-gate-corpus, drt, drt-zones → 188 passed; tsc 0
- Tree: c7c4cdec2b08c65893477d7c8459e5cf25c26c58; base 86a8c94b6
- Baseline-only: no
- Probes: `whenRead` with `exit` alone → both rows of last-words red; with `close` alone → the row of the bound red
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commit above; full check deferred (§9.2)
- Deviations: none
- Open: `OracleProcess` in packages/drt/src/run.ts also judges at `exit`: answers still in the pipe would be lost and a case blamed for the crash, which its second try corrects. Read, not seen; not changed here.
- Next: places whose child has no pipe, or where only the end counts, were left

### 2026-12-28T17:10Z · obj-O2 · review → review
- Did: head 034728dee, after the review: `close` in features/step-definitions/DrtSteps.ts and in one row of tests/heavy-queue.test.ts, `whenRead` for `run` in tests/memory-scope.test.ts. The proxy of packages/cli/test/effect-oracle-port-data.test.ts stays: its oracle has the output of the proxy itself (`inherit`), so the proxy reads nothing.
- Acceptance: tests/memory-scope, tests/heavy-queue, features/ts_lean_drt.steps → 74 passed
- Tree: 67e71d06d9c1b89058816c6d7d95d0bd2b824f84
- Open: a shard of `drt --jobs` is judged at `close` with no bound. Nothing that the DRT code starts has the shard's stderr; a program under test that itself starts a child with inherited output and leaves it would hold the shard for as long as that child lives. `OracleProcess`, which judges at `exit`, is repaired in T-P6-527.

### 2026-12-28T17:13Z · a091-successor · review → done
- Verdict: APPROVED, code 2da22766e (034728dee rebased onto 755253009; range-diff: both commits equal). It holds for a rebase with the same content.
- By reading: `close` never comes before `exit`, so the listener that `whenRead` sets at the exit is in time. A child that cannot start gives `error` and `close` without `exit` (seen in a trial); `hand-mutants` and `output-baseline` end through `error` then. The group of a mutant's run has to be ended at the exit, since what is left in it holds the pipe.
- Accepted: a shard of `drt --jobs` is judged at `close` with no bound, for the reason under Open above.
- Added on request: the places in `DrtSteps.ts`, `memory-scope` and `heavy-queue`. They were found by reading; a small trial of mine did not lose output at `exit` (0 of 100), so the loss is not shown for them.
- Run by me, at low weight: on f6282b8cf `last-words`, `drt-mutation-fresh` and both `helper-ends`, 95 of 95; on 034728dee `memory-scope`, `heavy-queue` and `last-words`, 72 of 72; on 2da22766e `tsc -p packages/tsconfig.json`, exit 0.
- **Not run by me**: `specs-wiring`, `drt-gate`, `effect-gate-corpus`, the other DRT files, the `hand-mutants` files, `compare-outputs`, the DRT feature, and the planted faults; those runs are the author's. No test file was run after the rebase.
- Open: `OracleProcess` (T-P6-527); `pnpm check`, deferred to the sentinel (PROTOCOL §9.2).

### 2026-12-28T19:31Z · obj-O2 · done → done (landing)
- Did: landed with T-P6-530 and T-P6-534 as 8aa637ed3, after the joint gate (17 checks green on tree df0c277da). ea179fbdf, 88394c1f9 and b176ed02f are the commits of this task on main; a23725fad9c9aea9e read all three.
- Found by the first joint gate: `script-tests` was red, tests/drt-mutation-key.test.ts copied three files of scripts/lib by name, and drt-mutant-run.mjs imports last-words.mjs since this task. The test copies the whole of scripts/lib now: 36 passed.
- Why the runs of this task did not find it: the author chose the test files by hand and did not ask which ones import drt-mutant-run.mjs. PROTOCOL §7 names no tests for a change under scripts/. Filed as T-P6-551. The gate's own rule (`testsNaming` in scripts/lib/gate-rules.mjs) did name the file.
- Looked at and left: the tests worker-result, with-main-lock, ts-canary and lean-canary copy named scripts too; none of those imports last-words.mjs.
