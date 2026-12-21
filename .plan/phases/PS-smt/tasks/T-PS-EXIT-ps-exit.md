---
id: T-PS-EXIT
title: "PS exit: SMT gates, ADR-EL-015 Accepted"
phase: PS
lane: smt
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-PS-06, T-PS-08, T-PS-09, T-PS-10, T-PS-11, T-PS-12, T-PS-24, T-PS-25, T-PS-26, T-P4-07, T-P2-EXIT, T-RUN-EXIT, T-CLAIM-EXIT, T-BUG-01, T-BUG-02]
human_gate: null
touches:
  - ".plan/reports/PS-exit.md"
  - "spec/decisions/015-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: [TSL-S8, TSL-E5, TSL-C6]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-EXIT — PS exit: SMT gates, ADR-EL-015 Accepted

> **Status:** `todo` · **Size:** S · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-06](T-PS-06-lean-smt-eval.md), [T-PS-08](T-PS-08-analyze-cli.md), [T-PS-09](T-PS-09-ps09-normative.md), [T-PS-10](T-PS-10-early-return-encoding.md), [T-PS-11](T-PS-11-replay-unbound-and-nan-inputs.md), [T-PS-12](T-PS-12-wire-spec-annotations.md), [T-PS-24](T-PS-24-analyze-claim-scenarios.md), [T-PS-25](T-PS-25-smt-row-confirmation-from-verdict.md), [T-PS-26](T-PS-26-lean-side-in-claim-invariants.md), [T-P4-07](../../P4-drt/tasks/T-P4-07-drt-mutation.md), [T-P2-EXIT](../../P2-translator/tasks/T-P2-EXIT-p2-exit.md)
> **Unblocks:** [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

The PS gates pass (TSL-S8 = 0; TSL-E5 median measured on a seeded-bug set; BOUNDED coverage recorded), and ADR-EL-015 is Accepted.

## Why

PROTOCOL §13.

## Read first

- [KPI-GATES › PS exit](../../../KPI-GATES.md)

## Deliverables

- the report + ADR flip + a CCR row

## Instructions

1. Seeded-bug set: reuse the DRT mutation list (T-P4-07) as false properties, and time to the confirmed counterexample.

## Acceptance criteria

- [ ] every hard PS row ✅
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Since T-PS-20, the analyze report (`smt-analyze/2`) holds no times. Read the TSL-E5 median from the stdout line `TSL-E5 bench median:` or from `bench.medianMs` in `<out>.timings.json` (`smt-analyze-timings/1`). Read TSL-C6 from the report's `summary` (per function). Read TSL-S8 from `summary.queries.unconfirmed`, not from `summary.unconfirmed` (T-PS-21).

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-10-05T03:00Z · impl-trk-01 · todo → todo
- Did: appended `T-RUN-EXIT, T-CLAIM-EXIT, T-BUG-01, T-BUG-02` to `depends_on` (cross-root edge, D-01 §3 "Phase-exit edges"; delivered by T-TRK-01): ADR-EL-015 is accepted only after the runner and claim epics and the two BUG fixes restore it (T2). Plan-maintenance edit, not a claim; no other change.
- Acceptance: `node scripts/check-plan.mjs` → exit 0 (no cycle, every edge resolves across roots)
- Deviations: none
- Open: none
- Next: this task is not eligible until the new dependencies are `done`.

### 2026-11-30T10:39Z · wf14-impl-T-PS-09 · todo → todo
- Did: appended `T-PS-24` to `depends_on` (filed by the T-PS-09 implementer, PROTOCOL §6 step 5, after review finding 1 of wf14-rev-T-PS-09): ADR-EL-015 is accepted only when its behaviors, invariants **and** scenarios have landed (harness CC-P3); BEH-EL-011 and the analyze/report half of BEH-EL-010 have no @REQ-EL scenario until T-PS-24 lands. Plan-maintenance edit, not a claim; no other change.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → exit 0 after `--write`
- Open: none

### 2026-12-01T03:20Z · wf17-impl-T-PS-24 · todo → todo
- Did: appended `T-PS-25` to `depends_on` (filed by the T-PS-24 implementer, PROTOCOL §6 step 5, after review finding F2 of wf17-rev-T-PS-24): INV-EL-011, one of ADR-EL-015's invariants, says no level is derived from a producer's own label, but an `smt-analyze/4` row's replay confirmation is read from its verdict word (a relabelled row passes `claimInvariants`; probe in T-PS-25). The flip waits until the code obeys the invariant or the invariant states the limit. Plan-maintenance edit, not a claim; no other change.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → exit 0 after `--write`
- Open: none
