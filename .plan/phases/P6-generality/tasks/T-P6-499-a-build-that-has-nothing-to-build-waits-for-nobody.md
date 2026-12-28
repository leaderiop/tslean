---
id: T-P6-499
title: "Tests run into their time limit while they wait for the Lean build of another check: a build with nothing to build waits for nobody, and one that waits says for whom"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T11:25Z
size: S
priority: critical-path
depends_on: [T-P6-422]
human_gate: null
touches:
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-499 — A build that has nothing to build waits for nobody

> **Filed 2026-12-28T11:25Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3. A gap of T-P6-422.

## Goal
No check of a gate, and no step of the full check, is red or slow only because it waits for the Lean build of another one.

## Why
Since T-P6-422 a Lean build holds a lock on its worktree. In the gate of the second train (8e018d002) `library` built `TsLean.Tests` for 666 s and held it all that time. `support-readers` ran beside it, and two of its tests reached their 120 s limit. They asked for `tsl-oracle`, which `lean-build` had built before: they waited for nothing. It can hit every gate whose branch changes `lean/`.

## Instructions
1. A build that finds the lock held asks `lake build --no-build` first, as the probes of the translator already do. Everything is built: that is the answer, and it does not wait.
2. A build that still waits says so after 10 s on the error output, with the process that holds the lock.
3. In the gate, two checks that compile Lean in the worktree do not overlap. The longest goes first, and all other checks run beside it. Mark them from what they really build.
4. The same question for the full check goes to T-P6-493.

## Acceptance criteria
- [ ] A row that is red without it: a build of what is built ends while another build holds the lock
- [ ] A build that waits names the process it waits for, through both doors, blocking and not
- [ ] A row of the gate: two checks that compile do not overlap, and a check that does not runs beside them
- [ ] The time of a gate before and after, from the logs
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
