---
id: T-P6-760
title: "No test row pays from its own time limit for the wait on another build of the shared Lean folder"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-31T02:41Z
size: S
priority: critical-path
depends_on: [T-P6-754]
human_gate: null
touches:
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/translate/test/support/lean-probe.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-760 — No test row pays from its own time limit for the wait on another build of the shared Lean folder

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. Found by landing place 1.

## Goal
A test that builds in the Lean folder of the worktree is not red because another check of the same gate builds there. The wait for the lock counts in no row's limit. The build itself does.

## Why
In the gate of place 1 (2026-12-31, 02:31 UTC) `packages/cli/test/analyze-lean-replay.test.ts` was red alone. Its output says: `lake build tsl-oracle has waited 10 s for another build in …/tsl-landing-1: process 4120472, … lake build TsLean.Tests`. The row "corpus mode resolves the oracle lazily …" has a limit of 120 s and was red after 120,043 ms. Two more rows of the file fell with it. In two earlier gates the same file was green (38 tests).

T-P6-754 had the same cause in `tests/stryker-lean-skip.test.ts`, but its repair does not fit here: that test needs nothing of the library, so it got a workspace of its own. The wait was not taken out of a limit there.

## What is known
- A build whose targets are all built takes no lock and waits for nobody (`quick` in `packages/cli/src/lean/build-lock.ts`). So only a file whose target is not built yet can wait.
- Candidates by their source: `analyze-lean-replay`, `drt-gate`, `effect-gate-corpus` (cli), `oracle` (translate), the 308 files that import `lean-probe`, the steps of `features/`, and the tests that start `analyze`, `drt` or `verify`. How many of them can really wait is not known.

## Plan
1. The list: every test that builds in the shared folder, from what the tests do and not from a search in their text alone, with the target and the limit that it runs under.
2. One way for all of them. To be tried first: the shared targets are built before the rows, in one place that waits for the lock without a limit and gives the build its own. The rows then find them built.
3. `build-lock.ts` and the limits of the product stay as they are.

## Acceptance
- [ ] The list is in this task, with the way in which it was found
- [ ] A row holds the lock on purpose for longer than the limit of the row that needs the build, and that row is green; before the change it is red
- [ ] A build that itself takes too long is still red, and says so
- [ ] A run of the one file by hand, without the gate, works in the same way
- [ ] A target that is missing or cannot be built still fails with its own message, never with a silent wait without end
- [ ] No limit was made longer to get there
- [ ] A new test that builds in the shared folder without this way is named by a check, or the task says why that cannot be
- [ ] `pnpm check` exits 0

## Handoff log

