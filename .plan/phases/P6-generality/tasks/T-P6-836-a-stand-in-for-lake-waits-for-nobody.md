---
id: T-P6-836
title: "A stand-in for lake waits for no build of the gate: each row has a repository, and so a lock, of its own"
phase: P6
lane: process
status: claimed
owner: obj-O1
claimed_at: 2027-01-01T16:20Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/support/fake-lake.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "tests/pipe-11-lean-run.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-836 — A stand-in for lake waits for no build of the gate

> **Filed 2027-01-01 under PROTOCOL §16** (O1) by obj-O1, on the order of the coordinator.

## Goal

No test row whose `lake` is a stand-in takes the build lock of the worktree.

## Why

`tests/pipe-11-lean-run.test.ts:102` ("50-lake-tslean: exits with lake's code …") was red in the gate of place 1 by its limit of 120 s. Alone it takes 10 s. A build locks the folder where it runs, whatever `lake` is (`packages/cli/src/lean/build-lock.ts`), and the row built in the worktree, where the gate was building.

## Plan

1. Record which locks the test files with a stand-in take, and list the rows that take the one of the worktree.
2. Each of these rows builds in a folder of its own that shows the repository by links.
3. The limits and `build-lock.ts` stay as they are.

## Acceptance criteria

- [ ] With the lock of the worktree held by another process during the whole run: the rows are red before, where the wait makes them red, and green after
- [ ] The recording shows no stand-in that takes the lock of the worktree
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope

- Rows that build with the real lake: they wait before the rows begin (`tests/support/shared-lean.mjs`, T-P6-760).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
