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
depends_on: [T-P6-03a, T-P6-03b, T-P6-03c, T-P6-04, T-P6-05, T-P6-06, T-P6-07, T-P6-08, T-P6-09, T-P6-13, T-P6-14, T-P6-15, T-P6-16, T-P6-17, T-P6-18, T-P6-19, T-P6-20, T-P6-21, T-P6-22, T-P6-23, T-P6-24, T-P6-01b, T-P6-25, T-P6-26, T-P6-27, T-P6-28, T-P6-29, T-P6-30, T-P6-31, T-P6-32, T-P6-33, T-P6-37]
human_gate: null
touches:
  - ".plan/reports/P6-exit.md"
kpis: [TSL-C3, TSL-C1]
adrs: []
evidence: []
---

# T-P6-EXIT — P6 exit: generality gates

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** critical-path
> **Depends on:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-03c](T-P6-03c-generality-proofs-c.md), and the ten construct-gap tasks T-P6-04 … T-P6-09 and T-P6-13 … T-P6-16 (filed by T-P6-02; ids T-P6-10 … T-P6-12 were never merged), and the eight construct tasks T-P6-17 … T-P6-24 filed by wf17-plan-P6 from the end-to-end measurement of library A (2026-12-01), and the ten H-14/H-15 tasks filed by wf17-plan-H14 (2026-12-01): [T-P6-01b](T-P6-01b-generality-readmission.md), T-P6-25 … T-P6-33
> **Unblocks:** [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

The P6 gates pass (TSL-C3 ≥ 60 %, hard, measured under the H-15 counting definition of T-P6-33 on the D-13 corpus; demo properties; the refusal-transparency row) and the exit report is written.

## Why

PROTOCOL §13.

## Read first

- [KPI-GATES › P6 exit](../../../KPI-GATES.md)

## Deliverables

- the report

## Instructions

1. Include the construct-gap tasks created and their status.
2. Report TSL-C3 on the scored D-13 corpus only; report the `controls` group (luxon, compare-versions) and `retired.md` separately (T-P6-29). The 60 % threshold is hard and is not re-baselined (H-15).

## Acceptance criteria

- [ ] every hard P6 row ✅
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T12:00Z · wf17-plan-H14 · todo → todo (plan amendment, PROTOCOL §6.3: H-14 / H-15)
- `depends_on` += T-P6-01b (D-13 re-admission), T-P6-25 (ADR-EL-006 amendment), T-P6-26 (per-flag strict gate), T-P6-27 (clause (e)), T-P6-28 (extract crash freedom), T-P6-29 (census controls and type-input line), T-P6-30 (unary `+`), T-P6-31 (default parameter values), T-P6-32 (`Date`/`Intl` model), T-P6-33 (TSL-C3 counting definition, H-15).
- H-15 (owner, 2026-12-01): TSL-C3 ≥ 60 % stays a **hard** P6 exit gate. A stricter counting definition (T-P6-33) never moves the threshold. Only the owner can waive a hard row (§13).
