---
id: T-P3-09
title: "Normative layer for ADR-EL-012"
phase: P3
lane: front
status: in-progress
owner: wf19-impl-T-P3-09
claimed_at: 2026-12-01T06:12:29Z
size: S
priority: normal
depends_on: [T-P3-07]
human_gate: null
touches:
  - "spec/behaviors/*.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
  - "features/ts_lean_extract.feature"
  - "features/ts_lean_extract.steps.test.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "features/README.md"
kpis: []
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-263
---

# T-P3-09 — Normative layer for ADR-EL-012

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-07](T-P3-07-ownership-corpus.md)
> **Unblocks:** [T-P3-EXIT](T-P3-EXIT-p3-exit.md)

## Goal

ADR-EL-012 have landed BEH-EL behaviour entries, INV-EL invariants naming their enforcing gate, @REQ-EL scenarios where user-visible, and traceability rows. That's the precondition for Accepted (harness CC-P3).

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
