---
id: T-P6-754
title: "The gate runs the scenarios of features/ when the code under them changes, and no test waits for the build of another check"
phase: P6
lane: process
status: claimed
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
