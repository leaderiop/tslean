---
id: T-PS-03
title: "Query planner and solver driver"
phase: PS
lane: smt
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-28T01:55Z
size: M
priority: normal
depends_on: [T-PS-01, T-PS-02]
human_gate: null
touches:
  - "packages/smt/src/plan.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/test/plan.test.ts"
kpis: [TSL-E5, TSL-C6]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-03 — Query planner and solver driver

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-01](T-PS-01-smt-encoder.md), [T-PS-02](T-PS-02-spec-annotations.md)
> **Unblocks:** [T-PS-04](T-PS-04-smt-replay.md), [T-PS-05](T-PS-05-smt-inputs.md)

## Goal

For each function, the planner issues: (1) a negated `ensures` under `requires` → counterexample or BOUNDED(N); (2) no-fail queries (can any checked op hit `unsafeNumber`/`nonIntegral`/`signOfZero` under `requires`?) → counterexample or BOUNDED(N). The driver runs them with timeouts and returns structured results.

## Why

These two query families cover spec debugging and the most common Lean obligation (proving `≠ fail`), before proof work starts.

## Read first

- `spec/components/010-smt-analyzer.md`

## Deliverables

- `plan.ts`, `solve.ts` + tests

## Instructions

1. Results: `{ kind: 'counterexample', model } | { kind: 'bounded', N } | { kind: 'unknown', reason }`.

## Acceptance criteria

- [ ] `pnpm vitest run packages/smt/test/plan.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never report `bounded` when the unrolling hit the bound flag. That's `unknown`.

## Out of scope

- Replay (PS-04)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
