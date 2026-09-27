---
id: T-M0-EXIT
title: "M0 exit: baseline KPIs, report, ADR-EL-001 Accepted"
phase: M0
lane: process
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-27T07:02:54Z
size: S
priority: normal
depends_on: [T-M0-03, T-M0-05, T-M0-06, T-M0-07, T-M0-08, T-M0-09, T-M0-10c, T-M0-12, T-M0-14, T-M0-15, T-M0-16, T-M0-11]
human_gate: null
touches:
  - ".plan/reports/M0-exit.md"
  - "spec/decisions/001-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: [TSL-S1, TSL-S6, TSL-C1, TSL-M1, TSL-M2, TSL-M3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-115
---

# T-M0-EXIT — M0 exit: baseline KPIs, report, ADR-EL-001 Accepted

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-03](T-M0-03-license.md), [T-M0-05](T-M0-05-fix-ill-typed-fixtures.md), [T-M0-06](T-M0-06-declare-number-assumption.md), [T-M0-07](T-M0-07-fix-utf16-sort.md), [T-M0-08](T-M0-08-audit-object-identity.md), [T-M0-09](T-M0-09-determinism-gate.md), [T-M0-10c](T-M0-10c-adrs-batch-c.md), [T-M0-12](T-M0-12-plan-lint.md), [T-M0-14](T-M0-14-ci-alignment.md), [T-M0-15](T-M0-15-idiom-freeze-ratchet.md), [T-M0-16](T-M0-16-planned-gates.md), [T-M0-11](T-M0-11-workspace-skeleton.md)
> **Unblocks:** [T-P0-EXIT](../../P0-front-end/tasks/T-P0-EXIT-p0-exit.md), [T-P1-EXIT](../../P1-lean-core/tasks/T-P1-EXIT-p1-exit.md), [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

The M0 gate is measured and passed, `reports/M0-exit.md` is written, and ADR-EL-001 (the idiom freeze) is **Accepted**.

## Why

Phase exits are the only place ADR statuses flip (PROTOCOL §13). The baseline numbers here are what later phases are measured against.

## Read first

- [KPI-GATES › Baseline and M0 exit](../../../KPI-GATES.md)
- [templates/PHASE-EXIT-REPORT.md](../../../templates/PHASE-EXIT-REPORT.md)

## Deliverables

- `reports/M0-exit.md` with every gate row measured (command + value + SHA)
- ADR-EL-001 status → Accepted in the file and in `index.yaml`
- a CCR row

## Instructions

1. Re-measure every baseline KPI at the current `main` SHA (census, fixture typecheck report, determinism, M3/M2 greps).
2. Fill in the report. If any hard row fails, don't flip the ADR; open follow-up tasks instead.

## Acceptance criteria

- [ ] every hard row in KPI-GATES › M0 exit is ✅ in the report
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- ADR-EL-001 is a process decision. Accept it as `Accepted — process decision; enforced by the idiom-freeze ratchet (T-M0-15)` (template T-5 qualified status), because there's no behaviour or scenario to land (review I6).

## Out of scope

- P0 work

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
