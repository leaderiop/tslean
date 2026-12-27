---
id: T-P6-422
title: "Two checks at once can meet an oracle that is being linked: a drt run was red once while the oracle was linked again; the oracle appears whole or not at all"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-27T20:47Z
size: S
priority: normal
depends_on: [T-P6-415]
human_gate: null
touches:
  - "features/step-definitions/DrtSteps.ts"
  - "features/ts_lean_drt.steps.test.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/start.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/translate/test/support/lean-probe.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-422 — The oracle appears whole or not at all

> **Filed 2026-12-27T20:17Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A run that asks the oracle never meets a half written one, whoever builds it at the same time.

## Why
In a trial of T-P6-418 two runner files of drt were red once and green when tried again; `.lake/build/bin/tsl-oracle` was linked again during that trial, as the base had moved. That the link was the cause is a guess: it was not reproduced. Two checks in one worktree could meet the same.

Measured since: Lake removes the oracle and links it again. In 4 of 4 rounds it was not there for 1.4 to 1.8 s, and in no poll (one each ms or so) was it there and not whole. So a run can miss it, but nothing says it can meet a half written one. The red run is better explained by something else: the base had moved, so the first scenario had to build the whole corpus at a load near 90, with 30 s for a test. That was not reproduced either.

Reproduced since: of two `drt` runs that start at once and both find the oracle stale, one is red now and then, because lake has no lock and the two builds overwrite each other's files. The limit of 30 s is not the cause: a scenario that took 60.8 s with the build of the corpus passed.

## Read first
- `packages/cli/src/pipeline/oracle-build.ts`, `withProxy` in `features/step-definitions/DrtSteps.ts`, T-P6-418.

## Instructions
1. Reproduce it first: a loop that links the oracle again while drt starts. If it cannot be reproduced, say so and look for another cause; change nothing on a guess.
2. The oracle is linked under a temporary name and renamed into place, or read under the lock that the build holds.
3. A run that finds an oracle asks whether it is of the present sources, and not only whether it is there.

## Acceptance criteria
- [ ] The loop is red before the repair and green after it, with the number of rounds
- [ ] A row for a second build during a run
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
