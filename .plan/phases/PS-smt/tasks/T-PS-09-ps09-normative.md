---
id: T-PS-09
title: "Normative layer for ADR-EL-015"
phase: PS
lane: evidence
status: in-progress
owner: wf14-impl-T-PS-09
claimed_at: "2026-11-30T09:42:48Z"
size: S
priority: normal
depends_on: [T-PS-07]
human_gate: null
touches:
  - "spec/behaviors/*.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-255
---

# T-PS-09 — Normative layer for ADR-EL-015

> **Status:** `todo` · **Size:** S · **Lane:** evidence · **Priority:** normal
> **Depends on:** [T-PS-07](T-PS-07-claim-levels.md)
> **Unblocks:** [T-PS-EXIT](T-PS-EXIT-ps-exit.md)

## Goal

ADR-EL-015 have landed BEH-EL behaviour entries, INV-EL invariants naming their enforcing gate, @REQ-EL scenarios where user-visible, and traceability rows. That's the precondition for Accepted (harness CC-P3).

## Why

Review I6: without the normative layer, flipping the ADR violates the repo's change-control rules.

## Read first

- `.harness/20-appendices/templates.md` T-3, T-4, T-5, T-11
- `spec/traceability.md`

## Deliverables

- the entries + scenarios + a CCR row

## Instructions

1. Allocate ids contiguously from the current high-water mark.

## Acceptance criteria

- [ ] spec gates exit 0
- [ ] each listed ADR has ≥ 1 BEH, ≥ 1 INV and a traceability row
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- The ADR flip (the phase exit)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
