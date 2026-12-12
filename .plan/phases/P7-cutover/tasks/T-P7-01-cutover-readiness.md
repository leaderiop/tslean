---
id: T-P7-01
title: "Cutover readiness review"
phase: P7
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-M0-EXIT, T-P0-EXIT, T-P1-EXIT, T-P2-EXIT, T-P3-EXIT, T-P4-EXIT, T-PS-EXIT, T-P5-EXIT, T-P6-EXIT, T-P4-08, T-P4-16, T-P4-19]
human_gate: null
touches:
  - ".plan/reports/P7-readiness.md"
kpis: []
adrs: []
evidence: []
---

# T-P7-01 — Cutover readiness review

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** critical-path
> **Depends on:** [T-M0-EXIT](../../M0-stabilize/tasks/T-M0-EXIT-m0-exit.md), [T-P0-EXIT](../../P0-front-end/tasks/T-P0-EXIT-p0-exit.md), [T-P1-EXIT](../../P1-lean-core/tasks/T-P1-EXIT-p1-exit.md), [T-P2-EXIT](../../P2-translator/tasks/T-P2-EXIT-p2-exit.md), [T-P3-EXIT](../../P3-ownership/tasks/T-P3-EXIT-p3-exit.md), [T-P4-EXIT](../../P4-drt/tasks/T-P4-EXIT-p4-exit.md), [T-PS-EXIT](../../PS-smt/tasks/T-PS-EXIT-ps-exit.md), [T-P5-EXIT](../../P5-adapters/tasks/T-P5-EXIT-p5-exit.md), [T-P6-EXIT](../../P6-generality/tasks/T-P6-EXIT-p6-exit.md), [T-P4-08](../../P4-drt/tasks/T-P4-08-nightly-ci.md), [T-P4-16](../../P4-drt/tasks/T-P4-16-nightly-record.md), [T-P4-19](../../P4-drt/tasks/T-P4-19-nightly-seven-green-nights.md)
> **Unblocks:** [T-P7-02](T-P7-02-repoint-gates.md)

## Goal

Every item of the ARCHITECTURE §5 cutover checklist is verified with evidence (commands, reports, dates) in `reports/P7-readiness.md`, and the human signs off.

## Why

Deleting the legacy pipeline is hard to reverse. It must follow proof, not optimism.

## Read first

- [ARCHITECTURE §5](../../../ARCHITECTURE.md)

## Deliverables

- the readiness report

## Instructions

1. For each checklist item, link the evidence file and the commit SHA.

## Acceptance criteria

- [ ] the checklist is 100 % with evidence
- [ ] the human sign-off is recorded in DECISIONS-NEEDED (H-3 for the rename; a cutover sign-off line)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Any unchecked item blocks P7-02…04.

## Out of scope

- Deletion

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
