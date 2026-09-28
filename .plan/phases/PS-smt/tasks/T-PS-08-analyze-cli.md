---
id: T-PS-08
title: "`ts-lean analyze` CLI, bench and analyze report"
phase: PS
lane: smt
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-28T08:47:58Z
size: M
priority: normal
depends_on: [T-PS-04, T-PS-05]
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/analyze.test.ts"
  - ".reports/tsl/smt/**"
kpis: [TSL-E5, TSL-C6]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-08 — `ts-lean analyze` CLI, bench and analyze report

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-04](T-PS-04-smt-replay.md), [T-PS-05](T-PS-05-smt-inputs.md)
> **Unblocks:** [T-PS-EXIT](T-PS-EXIT-ps-exit.md)

## Goal

`pnpm ts-lean analyze [--bench]` runs the planner over the corpus and writes `.reports/tsl/smt/analyze.json` (per function: REFUTED/BOUNDED(N)/unknown, times). `--bench` reports the TSL-E5 median on the seeded-bug set.

## Why

KPI-GATES PS rows 2–3 used commands no task delivered (review).

## Read first

- `packages/smt/src/*`

## Deliverables

- the subcommand + report + tests

## Instructions

1. —

## Acceptance criteria

- [ ] `pnpm ts-lean analyze` writes a schema-valid report
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
