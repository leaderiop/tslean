---
id: T-P6-532
title: "What a child process said is read whole before it is judged, and one test file checks the repository once"
phase: P6
lane: process
status: claimed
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
  - "tests/last-words.test.ts"
  - "tests/drt-mutation-fresh.test.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "vitest.config.ts"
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
