---
id: T-P6-754
title: "The gate runs the scenarios of features/ when the code under them changes, and no test waits for the build of another check"
phase: P6
lane: process
status: review
owner: obj-O3
claimed_at: 2026-12-31T01:45Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-table.test.ts"
  - "scripts/check-gate-readers.mjs"
  - "tests/gate-readers.test.ts"
  - "tests/stryker-lean-skip.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-754 — The gate runs the scenarios of features/ when the code under them changes, and no test waits for the build of another check

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. Both were found by landing place 1.

## Goal
A change of the code that the end-to-end scenarios run is judged by them before it lands. A test is not red because another check of the same gate builds.

## Why
1. The row `features` was asked for only by a change of `features/` or `fixtures/analyze-claims/`. T-P6-683 and T-P6-739 change what the scenarios run, and only the full check of `main` ran them, after the merge. The gate says so in one sentence (`NOT RUN HERE`), but only for a change under `packages/*/src/`, never for one of the Lean library.
2. `tests/stryker-lean-skip.test.ts` was red alone in place 1 (2026-12-31, 01:28 UTC): "has waited 10 s for another build", then the limit of 240 s. `library` built `TsLean.Tests` for 650 s and held the lock of the worktree. The checks beside it find everything built and need no lock (`compiles` in the table). This test asks for a target that does not exist, so it is never built, and it waits.

## What it costs
The 15 files of `features/` took 437 s of test time together at their last runs, the longest 42 s: about two minutes with four at a time. Each has a key, so one whose inputs are the same does not run.

## Acceptance
- [ ] A change of a package's source, of the Lean library or of the proofs asks for `features`; rows of the table
- [ ] The test builds its target in a folder of its own, for which nobody else holds a lock
- [ ] In the logs that this machine keeps, no other test has waited for the build of a worktree
- [ ] `pnpm check` exits 0

## Handoff log

### 2026-12-31T01:53Z · a091-successor-2 · claimed → review
- Did: the row `features` of the gate is asked for by every `packages/*/src/`, by `lean/`, `proof/` and the four helpers that the scenarios are made with, and its result counts only for the same code (`reads: CODE`). `scenariosLeftOut` in `check-gate-readers.mjs` holds the records of the scenarios against the table: a file that one of them reads and that does not ask for it is red. What runs every test file alike is in a list there. The probe of `stryker-lean-skip.test.ts` builds its missing target in a workspace of its own, for which no other check holds a lock.
- Acceptance: on 9a0748fac: `static-steps`, `source-readers`, `guards` and `source-rows` exit 0; 410 tests green in five files (check-plan 270, gate-table 58, gate-readers 35, gate 30, stryker-lean-skip 17). `check-gate-readers --any` was ok on the same code before the last test row. On the records of this machine, with all 15 scenario files, the new comparison names nothing; with the old row it names 780 files. `pnpm check` deferred to the sentinel (§9.2).
- Kind of change: local, not wide (reviewer a16a6959638695214): a table and tests. Its rows stand in place of a wide run.
- Not run: the scenarios themselves, whose code did not change.
- Tree: base 31d1024e9
- Baseline-only: no
- Probes: none
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: 9a0748fac
- Deviations: none
- Open: 1. The price is calculated, not measured in a gate: at most 437 s of test time for the 15 files at their last runs, the longest 42 s, so about two minutes with four at a time. 2. In the gate logs, red outputs and sentinel logs that are still here, no other test waited for a build of a worktree. `build-lock.ts` is as it was, so a new test that builds in the repository what is never built there would wait again.
- Next: it stands on main alone and can go into the next landing.
