---
id: T-P6-532
title: "What a child process said is read whole before it is judged, and one test file checks the repository once"
phase: P6
lane: process
status: review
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
- [ ] A child whose output is still in the pipe when it has ended is read whole (test)
- [ ] Each changed test file → exit 0
- [ ] Both rows of `drt-mutation-fresh` say what they said, with one check of the repository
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
