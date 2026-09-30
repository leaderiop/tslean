---
id: T-PS-14
title: "TSL-E5 soft-KPI miss: the seeded-bug bench median is 1.35 s against the < 1 s target"
phase: PS
lane: smt
status: in-progress
owner: omp-smt-2
claimed_at: 2026-09-30T01:41:00Z
size: S
priority: normal
depends_on: [T-PS-11]
human_gate: null
touches:
  - "packages/smt/src/solve.ts"
  - "packages/smt/src/check.ts"
  - "packages/smt/src/reify.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/smt/test/**"
  - "packages/cli/test/**"
kpis: [TSL-E5]
adrs: [ADR-EL-015]
evidence: []
ccr: null
---

# T-PS-14 — TSL-E5 soft-KPI miss (bench median above 1 s)

> **Status:** `todo` · **Size:** S · **Lane:** smt · **Priority:** normal
> **Found by:** T-PS-11 (measured) and its review (omp-reviewer, 2026-09-30). KPI-GATES: "a missed soft row is recorded with a remediation task".

## Goal

`pnpm ts-lean analyze --bench` reports a median time from false property to replay-confirmed counterexample below 1 s on the seeded-bug set, or the exit report records the measured median and why the target is not reachable.

## Why

Before T-PS-11 the bench "confirmed" its seeded bugs without executing them (the runner reported the import failure of a non-existent `bench.ts` as a throw), so its median measured the solver alone. With real replay (a fresh worker thread per attempt, plus the solver's tier and localization calls) T-PS-11 measured 1.35 s; the review re-measured 1222 / 1213 / 1185 ms (4/4 REFUTED, main after the T-PS-11 merge). TSL-E5 is a soft row of the PS gate (median < 1 s).

## Instructions

1. Profile one bench entry: solver calls (tiers, localization re-runs at depths 1…N−1), Z3 initialization per `runCheck` (`init()` and a new `Context` per call), worker start-up and module import in `runTs`.
2. Remove the avoidable costs (reuse one Z3 API instance across calls; skip localization when the model's loops never iterate; reuse a warm worker per module for replay attempts) without weakening any gate or timeout.
3. Record the before/after median with the command and commit.

## Acceptance criteria

- [ ] bench median < 1 s, or the measured value and the remaining cost breakdown recorded for the PS exit report
- [ ] 4/4 seeded bugs still REFUTED by real replay
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
