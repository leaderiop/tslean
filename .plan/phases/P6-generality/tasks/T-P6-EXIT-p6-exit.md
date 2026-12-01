---
id: T-P6-EXIT
title: "P6 exit: generality gates"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P6-03a, T-P6-03b, T-P6-03c, T-P6-04, T-P6-05, T-P6-06, T-P6-07, T-P6-08, T-P6-09, T-P6-13, T-P6-14, T-P6-15, T-P6-16, T-P6-17, T-P6-18, T-P6-19, T-P6-20, T-P6-21, T-P6-22, T-P6-23, T-P6-24]
human_gate: null
touches:
  - ".plan/reports/P6-exit.md"
kpis: [TSL-C3, TSL-C1]
adrs: []
evidence: []
---

# T-P6-EXIT — P6 exit: generality gates

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** critical-path
> **Depends on:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-03c](T-P6-03c-generality-proofs-c.md), and the ten construct-gap tasks T-P6-04 … T-P6-09 and T-P6-13 … T-P6-16 (filed by T-P6-02; ids T-P6-10 … T-P6-12 were never merged), and the eight construct tasks T-P6-17 … T-P6-24 filed by wf17-plan-P6 from the end-to-end measurement of library A (2026-12-01)
> **Unblocks:** [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

The P6 gates pass (TSL-C3 ≥ 60 %, demo properties) and the exit report is written.

## Why

PROTOCOL §13.

## Read first

- [KPI-GATES › P6 exit](../../../KPI-GATES.md)

## Deliverables

- the report

## Instructions

1. Include the construct-gap tasks created and their status.

## Acceptance criteria

- [ ] every hard P6 row ✅
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
