---
id: T-P3-EXIT
title: "P3 exit: refusal-precision sample, ADR-EL-012 Accepted"
phase: P3
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P3-07, T-P3-09, T-P2-EXIT, T-FLOW-EXIT, T-P3-16]
human_gate: null
touches:
  - ".plan/reports/P3-exit.md"
  - ".plan/reports/P3-refusal-sample.md"
  - "spec/decisions/012-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: [TSL-C5]
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-EXIT — P3 exit: refusal-precision sample, ADR-EL-012 Accepted

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-07](T-P3-07-ownership-corpus.md), [T-P3-09](T-P3-09-p309-normative.md), [T-P2-EXIT](../../P2-translator/tasks/T-P2-EXIT-p2-exit.md)
> **Unblocks:** [T-P5-EXIT](../../P5-adapters/tasks/T-P5-EXIT-p5-exit.md), [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md), [T-P8-01](../../P8-heap/tasks/T-P8-01-heap-memo.md)

## Goal

The P3 gates pass. A sample of 50 real refusals (from the qadi census) is hand-classified as correct or spurious (TSL-C5 ≥ 95 %). ADR-EL-012 is Accepted.

## Why

PROTOCOL §13. Refusal precision keeps Tier 1 from being uselessly strict.

## Read first

- [KPI-GATES › P3 exit](../../../KPI-GATES.md)

## Deliverables

- the reports + ADR flip + a CCR row

## Instructions

1. Sample with a fixed seed. Record each refusal with its code and the classifier's reasoning.

## Acceptance criteria

- [ ] every hard P3 row ✅
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Spurious refusals become follow-up tasks, not silent rule changes.

## Out of scope

- P4

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-10-05T03:00Z · impl-trk-01 · todo → todo
- Did: appended `T-FLOW-EXIT` to `depends_on` (cross-root edge, D-01 §3 "Phase-exit edges"; delivered by T-TRK-01): ADR-EL-012 is accepted only after the flow-position epic restores it (T2). Plan-maintenance edit, not a claim; no other change.
- Acceptance: `node scripts/check-plan.mjs` → exit 0 (no cycle, every edge resolves across roots)
- Deviations: none
- Open: none
- Next: this task is not eligible until the new dependencies are `done`.
