---
id: T-P5-EXIT
title: "P5 exit: adapters, Effect proof port, ADR-EL-016 Accepted"
phase: P5
lane: adapters
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P5-04a, T-P5-04b, T-P5-04c, T-P5-04d, T-P5-04e, T-P5-03c, T-P5-05, T-P5-06, T-P5-07, T-P5-08, T-P5-09, T-P5-10, T-P5-11, T-P5-12, T-P5-14, T-P5-15, T-P5-16, T-P5-17, T-P5-18, T-P5-19, T-P5-20, T-P5-21, T-P5-22, T-P3-EXIT, T-P4-EXIT]
human_gate: null
touches:
  - ".plan/reports/P5-exit.md"
  - ".plan/reports/P5-proof-port/README.md"
  - "spec/decisions/016-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: [TSL-C1, TSL-S7]
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-EXIT — P5 exit: adapters, Effect proof port, ADR-EL-016 Accepted

> **Status:** `todo` · **Size:** S · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-04a](T-P5-04a-effect-proof-port-a.md), [T-P5-04b](T-P5-04b-effect-proof-port-b.md), [T-P5-04c](T-P5-04c-effect-proof-port-c.md), [T-P5-04d](T-P5-04d-effect-proof-port-d.md), [T-P5-04e](T-P5-04e-effect-proof-port-e.md), [T-P5-03c](T-P5-03c-effect-drt.md), [T-P5-05](T-P5-05-async-adapter.md), [T-P5-06](T-P5-06-json-adapter.md), [T-P5-07](T-P5-07-schema-inputs.md), [T-P5-08](T-P5-08-p508-normative.md), [T-P5-11](T-P5-11-effect-drt-gate-wiring.md), [T-P5-12](T-P5-12-schema-domain-report-wiring.md), [T-P3-EXIT](../../P3-ownership/tasks/T-P3-EXIT-p3-exit.md), [T-P4-EXIT](../../P4-drt/tasks/T-P4-EXIT-p4-exit.md)
> **Unblocks:** [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

The P5 gates pass (every Effect-based legacy theorem ported or documented; TSL-C1 ≥ 75 % soft), and ADR-EL-016 is Accepted.

## Why

PROTOCOL §13.

## Read first

- [KPI-GATES › P5 exit](../../../KPI-GATES.md)

## Deliverables

- reports + ADR flip + a CCR row

## Instructions

1. Re-run the census end to end.

## Acceptance criteria

- [ ] every hard P5 row ✅
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
