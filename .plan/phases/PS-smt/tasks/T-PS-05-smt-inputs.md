---
id: T-PS-05
title: "SMT-generated DRT inputs for preconditions"
phase: PS
lane: smt
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-28T03:55Z
size: S
priority: normal
depends_on: [T-PS-03, T-P4-03]
human_gate: null
touches:
  - "packages/smt/src/inputs.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/smt/test/inputs.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-015, ADR-EL-014]
evidence: [EV-16]
---

# T-PS-05 — SMT-generated DRT inputs for preconditions

> **Status:** `todo` · **Size:** S · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-03](T-PS-03-smt-planner.md), [T-P4-03](../../P4-drt/tasks/T-P4-03-arbitraries.md)
> **Unblocks:** [T-PS-08](T-PS-08-analyze-cli.md)

## Goal

For functions whose random inputs mostly hit out-of-model results or violate `requires`, the DRT runner can ask the SMT analyzer for K distinct precondition-satisfying inputs (blocking-clause enumeration, as in EV-16) and mix them into the random stream.

## Why

Random generators are weak on tight preconditions (review T10a). EV-16 generated 5 valid inputs in 4.5 ms.

## Read first

- EV-16 in the evidence log

## Deliverables

- `inputs.ts` + DRT integration flag `--smt-inputs` + tests

## Instructions

1. Cap per-function enumeration (default 50) and time (2 s).

## Acceptance criteria

- [ ] on the `transfer` corpus function, the out-of-model ratio drops (report before/after)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep the SMT-derived inputs deterministic for a given seed.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
