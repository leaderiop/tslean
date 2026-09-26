---
id: T-P7-EXIT
title: "P7 exit: cutover complete"
phase: P7
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P7-04, T-P7-05, T-P7-06]
human_gate: null
touches:
  - ".plan/reports/P7-exit.md"
  - "spec/decisions/*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: [TSL-S1, TSL-S2, TSL-S3, TSL-C1, TSL-C3, TSL-M1, TSL-M2, TSL-M3, TSL-M4]
adrs: [ADR-EL-017]
evidence: []
---

# T-P7-EXIT — P7 exit: cutover complete

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** critical-path
> **Depends on:** [T-P7-04](T-P7-04-rename.md), [T-P7-05](T-P7-05-docs.md), [T-P7-06](T-P7-06-p706-normative.md)
> **Unblocks:** —

## Goal

The cutover is complete, the final KPI snapshot is recorded against the M0 baseline, and ADR-EL-017 is Accepted.

## Why

PROTOCOL §13; the project-level before/after evidence.

## Read first

- [KPI-GATES](../../../KPI-GATES.md)
- `reports/M0-baseline.md`

## Deliverables

- the final report (every TSL KPI: baseline → now) + a CCR row

## Instructions

1. —

## Acceptance criteria

- [ ] every hard gate across phases is ✅ in the final snapshot
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
