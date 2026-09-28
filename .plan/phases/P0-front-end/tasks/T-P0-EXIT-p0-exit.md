---
id: T-P0-EXIT
title: "P0 exit: gates, front-end hygiene check, ADRs Accepted"
phase: P0
lane: front
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T07:00:00Z
size: S
priority: normal
depends_on: [T-P0-13, T-P0-14, T-P0-15, T-P0-16, T-P0-17, T-P0-18, T-P0-20, T-P0-21, T-P0-22, T-M0-EXIT]
human_gate: null
touches:
  - ".plan/reports/P0-exit.md"
  - "spec/decisions/002-*.md"
  - "spec/decisions/003-*.md"
  - "spec/decisions/004-*.md"
  - "spec/decisions/005-*.md"
  - "spec/decisions/006-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: [TSL-S1, TSL-M3, TSL-M4, TSL-S6, TSL-P1, TSL-P2, TSL-C1]
adrs: [ADR-EL-003, ADR-EL-004, ADR-EL-005, ADR-EL-006, ADR-EL-002]
evidence: []
ccr: CCR-EL-130
---

# T-P0-EXIT — P0 exit: gates, front-end hygiene check, ADRs Accepted

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-13](T-P0-13-census-v2.md), [T-P0-14](T-P0-14-corpus-parity.md), [T-P0-15](T-P0-15-legacy-bridge-ts7.md), [T-P0-16](T-P0-16-bdd-extract.md), [T-P0-17](T-P0-17-ts-canary.md), [T-P0-18](T-P0-18-thrown-types.md), [T-P0-20](T-P0-20-assumption-lint.md), [T-P0-21](T-P0-21-construct-coverage.md), [T-P0-22](T-P0-22-p0-normative.md), [T-M0-EXIT](../../M0-stabilize/tasks/T-M0-EXIT-m0-exit.md)
> **Unblocks:** [T-P2-EXIT](../../P2-translator/tasks/T-P2-EXIT-p2-exit.md), [T-P3-01](../../P3-ownership/tasks/T-P3-01-ownership-spec.md), [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

Every P0 gate row is measured and passes, and ADR-EL-002…006 are Accepted (their normative layer landed in T-P0-22).

## Why

PROTOCOL §13. TSL-M3 needs a permanent gate, or regressions creep back.

## Read first

- [KPI-GATES › P0 exit](../../../KPI-GATES.md)

## Deliverables

- `.plan/reports/P0-exit.md`
- the ADR status flips + a CCR row

## Instructions

1. Measure each row with its command at one SHA. Open follow-up tasks for soft misses.

## Acceptance criteria

- [ ] every hard row ✅ in `.plan/reports/P0-exit.md`
- [ ] `node scripts/check-front-hygiene.mjs` exits 0 (created by T-P0-04)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A hard row can only be waived by the human, with the reason recorded (PROTOCOL §13).

## Out of scope

- P1/P2 work

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
