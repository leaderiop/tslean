---
id: T-P4-EXIT
title: "P4 exit: DRT gates, ADR-EL-014 Accepted"
phase: P4
lane: drt
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P4-06, T-P4-07, T-P4-09, T-P4-15, T-P2-EXIT, T-VAL-EXIT, T-P4-29]
human_gate: null
touches:
  - ".plan/reports/P4-exit.md"
  - "spec/decisions/014-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: [TSL-S3, TSL-S7, TSL-P4]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-EXIT — P4 exit: DRT gates, ADR-EL-014 Accepted

> **Status:** `todo` · **Size:** S · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-06](T-P4-06-test262-subset.md), [T-P4-07](T-P4-07-drt-mutation.md), [T-P4-09](T-P4-09-p409-normative.md), [T-P2-EXIT](../../P2-translator/tasks/T-P2-EXIT-p2-exit.md)
> **Unblocks:** [T-P5-EXIT](../../P5-adapters/tasks/T-P5-EXIT-p5-exit.md), [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

The P4 gates pass (0 divergences at nightly scale, a 100 % harness mutation score, the test262 subset rate recorded), and ADR-EL-014 is Accepted.

## Why

PROTOCOL §13.

## Read first

- [KPI-GATES › P4 exit](../../../KPI-GATES.md)

## Deliverables

- the report + ADR flip + a CCR row

## Instructions

1. Include the out-of-model ratios per function and the list of functions with > 50 % (follow-ups).

## Acceptance criteria

- [ ] every hard P4 row ✅
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-10-05T03:00Z · impl-trk-01 · todo → todo
- Did: appended `T-VAL-EXIT` to `depends_on` (cross-root edge, D-01 §3 "Phase-exit edges"; delivered by T-TRK-01): ADR-EL-014 is accepted only after the value-codec epic restores it (T2). Plan-maintenance edit, not a claim; no other change.
- Acceptance: `node scripts/check-plan.mjs` → exit 0 (no cycle, every edge resolves across roots)
- Deviations: none
- Open: none
- Next: this task is not eligible until the new dependencies are `done`.
