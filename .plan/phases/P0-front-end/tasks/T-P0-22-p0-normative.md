---
id: T-P0-22
title: "Normative layer for P0 ADRs (behaviours, invariants, traceability)"
phase: P0
lane: front
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-28T01:14:28Z
size: M
priority: normal
depends_on: [T-P0-14, T-P0-16]
human_gate: null
touches:
  - "spec/behaviors/*.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-002, ADR-EL-003, ADR-EL-004, ADR-EL-005, ADR-EL-006]
evidence: []
---

# T-P0-22 — Normative layer for P0 ADRs (behaviours, invariants, traceability)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-14](T-P0-14-corpus-parity.md), [T-P0-16](T-P0-16-bdd-extract.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md)

## Goal

ADR-EL-002…006 each have landed `BEH-EL-NNN` behaviour entries, `INV-EL-NNN` invariants with an enforcement mechanism, `@REQ-EL` scenarios (T-P0-16) and traceability rows. Those are the preconditions for Accepted (harness CC-P3, template T-5).

## Why

Review I6: the harness only allows Proposed → Accepted once behaviour + invariant + scenario have landed. No task authored them.

## Read first

- `.harness/20-appendices/templates.md` T-3, T-4
- `spec/process/requirement-id-scheme.md` (allocation rules)
- `spec/traceability.md`

## Deliverables

- behaviour doc(s) + invariants + traceability rows + a CCR row

## Instructions

1. Allocate BEH-EL/INV-EL ids contiguously from the current high-water mark (blocks of 8 per behaviour file).

## Acceptance criteria

- [ ] spec gates exit 0
- [ ] every ADR accepted at P0 exit has ≥ 1 BEH, ≥ 1 INV and ≥ 1 REQ in traceability
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- INV entries must name the gate that enforces them (e.g. TSL-S1 → the typecheck/extract gate).

## Out of scope

- The flip itself (T-P0-EXIT)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
