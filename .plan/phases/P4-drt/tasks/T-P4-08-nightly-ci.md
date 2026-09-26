---
id: T-P4-08
title: "Nightly CI: DRT nightly profile, canaries, 7-day record"
phase: P4
lane: drt
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P4-05, T-P0-17, T-P1-11, T-M0-14]
human_gate: H-10
touches:
  - ".github/workflows/nightly.yml"
  - ".reports/tsl/nightly/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-08 — Nightly CI: DRT nightly profile, canaries, 7-day record

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal · Human gate: **H-10** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** [T-P4-05](T-P4-05-drt-gate.md), [T-P0-17](../../P0-front-end/tasks/T-P0-17-ts-canary.md), [T-P1-11](../../P1-lean-core/tasks/T-P1-11-lean-canary.md), [T-M0-14](../../M0-stabilize/tasks/T-M0-14-ci-alignment.md)
> **Unblocks:** [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

A scheduled workflow runs the DRT nightly profile (≥ 10⁶ cases), the TypeScript and Lean canaries, and (if it's slow) the mutation gate, publishing results as artifacts. After the human enables it (H-10), 7 consecutive green nights are recorded.

## Why

The cutover checklist needs 7 nightly DRT runs (ARCHITECTURE §5), and R-1/R-2 need canaries. Nothing ran them (review I5, missing T-P4-08).

## Read first

- `.github/workflows/check.yml`
- [DECISIONS-NEEDED H-10](../../../DECISIONS-NEEDED.md)

## Deliverables

- the workflow file
- a record page listing each night's run

## Instructions

1. The agent writes and validates the YAML. Only the human can push and enable it (H-10).

## Acceptance criteria

- [ ] the YAML parses
- [ ] after H-10: 7 consecutive green runs recorded
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
