---
id: T-P2-17
title: "Normative layer for P2 ADRs"
phase: P2
lane: translate
status: in-progress
owner: wf19-impl-T-P2-17
claimed_at: 2026-12-01T06:52:01Z
size: S
priority: normal
depends_on: [T-P2-12]
human_gate: null
touches:
  - "spec/behaviors/*.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
  - "features/ts_lean_verify.feature"
  - "features/ts_lean_verify.steps.test.ts"
  - "features/step-definitions/VerifySteps.ts"
  - "features/README.md"
kpis: []
adrs: [ADR-EL-010, ADR-EL-013]
evidence: []
ccr: CCR-EL-267
---

# T-P2-17 — Normative layer for P2 ADRs

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-12](T-P2-12-census-e2e-bdd.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

ADR-EL-010, ADR-EL-013 have landed BEH-EL behaviour entries, INV-EL invariants naming their enforcing gate, @REQ-EL scenarios where user-visible, and traceability rows. That's the precondition for Accepted (harness CC-P3).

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
