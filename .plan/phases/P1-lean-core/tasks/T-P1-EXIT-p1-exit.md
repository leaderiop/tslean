---
id: T-P1-EXIT
title: "P1 exit: gates, report, ADRs Accepted"
phase: P1
lane: lean
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-27T07:24Z
size: S
priority: normal
depends_on: [T-P1-05, T-P1-06, T-P1-08, T-P1-10, T-P1-11, T-P1-12, T-M0-EXIT]
human_gate: null
touches:
  - ".plan/reports/P1-exit.md"
  - "spec/decisions/007-*.md"
  - "spec/decisions/008-*.md"
  - "spec/decisions/009-*.md"
  - "spec/decisions/011-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: [TSL-S5, TSL-S7, TSL-E4]
adrs: [ADR-EL-007, ADR-EL-008, ADR-EL-009, ADR-EL-011]
evidence: []
ccr: CCR-EL-117
---

# T-P1-EXIT — P1 exit: gates, report, ADRs Accepted

> **Status:** `todo` · **Size:** S · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-05](T-P1-05-number-justification.md), [T-P1-06](T-P1-06-jsstring.md), [T-P1-08](T-P1-08-map-set-math-object.md), [T-P1-10](T-P1-10-fixpoint-reasoning.md), [T-P1-11](T-P1-11-lean-canary.md), [T-P1-12](T-P1-12-p1-normative.md), [T-M0-EXIT](../../M0-stabilize/tasks/T-M0-EXIT-m0-exit.md)
> **Unblocks:** [T-P2-EXIT](../../P2-translator/tasks/T-P2-EXIT-p2-exit.md), [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

P1 gates are measured and pass, and ADR-EL-007/007/008/010 are Accepted.

## Why

PROTOCOL §13.

## Read first

- [KPI-GATES › P1 exit](../../../KPI-GATES.md)

## Deliverables

- `reports/P1-exit.md`
- ADR flips + a CCR row

## Instructions

1. Include the list of experimental Lean features used (TSL-E4) and the grid sizes.

## Acceptance criteria

- [ ] every hard P1 row ✅
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- ADR-EL-010 (loops) flips at P2, not here.

## Out of scope

- P2

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
