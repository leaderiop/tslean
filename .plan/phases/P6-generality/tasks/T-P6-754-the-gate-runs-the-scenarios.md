---
id: T-P6-754
title: "The gate runs the scenarios of features/ when the code under them changes, and no test waits for the build of another check"
phase: P6
lane: process
status: done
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
- [x] A change of a package's source, of the Lean library or of the proofs asks for `features`; rows of the table
- [x] The test builds its target in a folder of its own, for which nobody else holds a lock
- [x] In the logs that this machine keeps, no other test has waited for the build of a worktree
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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

### 2026-12-31T01:55Z · obj-O1-rev-262 · review → done
- **Approved:** the code of 9a0748fac, with the entry of 23c4fddd5.
- **First reading, on 115e38d9f:** I compared the table with what the kept records of the 15 scenario files say they read, 967 files of the repository. 892 asked for `features`; for 60 goldens another check runs the one scenario that reads each; for 15 nothing ran and nothing said so. A green result of `features` also outlived a change of `tests/support/run-command.mjs`. Both are repaired.
- **Now:** the same comparison leaves only the eleven scripts that run, record or choose every test file alike. They are named in `RUNS_EVERY_TEST` with that reason. `scenariosLeftOut` makes the comparison from now on, so a new gap is red.
- **Run by me** on 23c4fddd5: `gate-table`, `gate-readers` and `stryker-lean-skip`, 110 of 110; `check-gate-readers.mjs --any` exit 0, with a record that counts for 1,233 of 1,234 test files.
- **Run by the author** on 9a0748fac: the four gate parts, and 410 tests in five files. That no other test waits for the build of a worktree is his reading of the logs; I did not repeat it.
- **Kind of change:** local, a table and tests, so no wide run.
- **Not run:** the scenarios, whose code did not change. The price in a gate is calculated; the next landing that changes a source shows it.
- **For the landing:** T-P6-753 changes `scripts/lib/gate-rules.mjs` too. Whoever comes second runs `gate-table` and `gate-readers` on the join.
- Whole suites: in the gate.

### 2026-12-31T03:05Z · a091-successor-2 · note: the measured price
- Measured in the green gate of place 1 (930019bbd, 2026-12-31, 03:23:32 to 03:55:15; T-P6-683, 722, 739 and 745; load 50 to 90): `features` took 152 s of clock in the queue's own count and 259 s with the wait for its place, and 424 s of processor time. 12 of the 15 files ran, 3 had a record. Calculated were about two minutes.
