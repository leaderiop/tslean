---
id: T-P4-08
title: "Nightly CI: DRT nightly profile, canaries, 7-day record"
phase: P4
lane: drt
status: in-progress
owner: wf47-impl-T-P4-08
claimed_at: 2026-12-11T22:41:51Z
size: M
priority: normal
depends_on: [T-P4-05, T-P0-17, T-P1-11, T-M0-14, T-P2-101]
human_gate: H-10
touches:
  - ".github/workflows/nightly.yml"
  - ".reports/tsl/nightly/README.md"
  - "tests/nightly-workflow.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-08 — Nightly CI: DRT nightly profile, canaries, 7-day record

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal · Human gate: **H-10** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** [T-P4-05](T-P4-05-drt-gate.md), [T-P0-17](../../P0-front-end/tasks/T-P0-17-ts-canary.md), [T-P1-11](../../P1-lean-core/tasks/T-P1-11-lean-canary.md), [T-M0-14](../../M0-stabilize/tasks/T-M0-14-ci-alignment.md)
> **Unblocks:** [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

A scheduled workflow runs the DRT nightly profile (≥ 10⁶ cases) and the TypeScript and Lean canaries, publishing results as artifacts, and checks that the mutation runner is alive (re-scoped 2026-12-02, see below). After the human enables it (H-10), 7 consecutive green nights are recorded.

## Why

**Mutation gate (re-scoped 2026-12-02 by the owner-delegated agent panel, wf_50afc3f3-c64, record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md)):** the T-P2-101 continuous runner supersedes this workflow as the authority on mutation scores. The nightly `TSL_MUTATION=nightly` mode becomes a **runner liveness check only**: it reads the `mutation-ledger` branch and fails when the newest attestation of tsir, front or translate is older than the staleness bound set by T-P2-108, or the runner has posted no heartbeat. It does not run Stryker and its result is never cited as a score. Dedicated runner hardware is owner gate H-16, not H-10.


The cutover checklist needs 7 nightly DRT runs (ARCHITECTURE §5), and R-1/R-2 need canaries. Nothing ran them (review I5, missing T-P4-08).

## Read first

- `.github/workflows/check.yml`
- [DECISIONS-NEEDED H-10](../../../DECISIONS-NEEDED.md)

## Deliverables

- the workflow file
- a record page listing each night's run

## Instructions

1. The agent writes and validates the YAML. Only the human can push and enable it (H-10).
2. The mutation job is a liveness check of the T-P2-101 runner over the `mutation-ledger` branch (fetch the branch; compare the newest attestation dates with the T-P2-108 bound). It never runs Stryker.

## Acceptance criteria

- [ ] the YAML parses
- [ ] the mutation job is a runner liveness check only (cite the job lines; it fails on a fixture ledger whose newest attestation is past the bound)
- [ ] after H-10: 7 consecutive green runs recorded
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-02 · orchestrator · re-scoped (agent panel)
- Decision: owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15. Superseded as the mutation authority by the T-P2-101 continuous runner; the nightly `TSL_MUTATION` mode becomes a runner liveness check only. The hardware question is H-16 (Open). Goal, Why, Instructions and Acceptance edited; depends_on += T-P2-101.
