---
id: T-P5-08
title: "Normative layer for ADR-EL-016"
phase: P5
lane: adapters
status: in-progress
owner: wf105-impl-T-P5-08
claimed_at: 2026-12-17T13:38:28Z
size: S
priority: normal
depends_on: [T-P5-04a]
human_gate: null
touches:
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
  - "features/ts_lean_extract.feature"
  - "features/ts_lean_extract.steps.test.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "features/README.md"
  - "tests/t-p5-08-adapter-boundary.test.ts"
kpis: []
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-330
---

# T-P5-08 — Normative layer for ADR-EL-016

> **Status:** `todo` · **Size:** S · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-04a](T-P5-04a-effect-proof-port-a.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

ADR-EL-016 have landed BEH-EL behaviour entries, INV-EL invariants naming their enforcing gate, @REQ-EL scenarios where user-visible, and traceability rows. That's the precondition for Accepted (harness CC-P3).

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
