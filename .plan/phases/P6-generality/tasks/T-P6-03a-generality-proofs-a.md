---
id: T-P6-03a
title: "Demo properties on generality library A"
phase: P6
lane: translate
status: claimed
owner: wf17-impl-T-P6-03a
claimed_at: 2026-12-01T01:33:36Z
size: L
priority: critical-path
depends_on: [T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06]
human_gate: null
touches:
  - "proof/TsLeanProofs/Generality/A/**"
  - ".plan/reports/P6-generality-a.md"
kpis: [TSL-C3, TSL-E1]
adrs: []
evidence: []
---

# T-P6-03a — Demo properties on generality library A

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md), [T-PS-07](../../PS-smt/tasks/T-PS-07-claim-levels.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md)
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

For generality library A (the first in H-4's list), at least 3 meaningful properties are PROVEN, with DRT TESTED evidence and SMT BOUNDED checks where applicable.

## Why

The generality claim needs proofs, not only extraction rates (KPI-GATES P6 row 3).

## Read first

- the library docs/tests
- `lean/TsLean/Spec.lean`

## Deliverables

- the proofs + a report file

## Instructions

1. Pick properties with the library's own tests as oracles. Record which test inspired each property.

## Acceptance criteria

- [ ] ≥ 3 PROVEN properties for this library in `report.json`
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Avoid trivial properties (a reviewer checks meaningfulness).

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
