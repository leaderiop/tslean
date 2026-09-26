---
id: T-M0-10c
title: "Author ADR-EL-012…017 (Proposed)"
phase: M0
lane: process
status: in-progress
owner: codex-r
claimed_at: 2026-09-26T08:08Z
size: M
priority: normal
depends_on: [T-M0-10b]
human_gate: null
touches:
  - "spec/decisions/012-*.md"
  - "spec/decisions/013-*.md"
  - "spec/decisions/014-*.md"
  - "spec/decisions/015-*.md"
  - "spec/decisions/016-*.md"
  - "spec/decisions/017-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-012, ADR-EL-013, ADR-EL-014, ADR-EL-015, ADR-EL-016, ADR-EL-017]
evidence: []
ccr: CCR-EL-096
---

# T-M0-10c — Author ADR-EL-012…017 (Proposed)

> **Status:** `in-progress` · **Size:** M · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-10b](T-M0-10b-adrs-batch-b.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md), [T-P3-01](../../P3-ownership/tasks/T-P3-01-ownership-spec.md), [T-P5-01](../../P5-adapters/tasks/T-P5-01-effect-adapter-spec.md)

## Goal

ADRs for ownership, file layout, DRT, SMT claim levels, Effect-as-adapter and the rename exist as Proposed (the rename ADR is explicitly conditional on H-3).

## Why

They complete the normative record so every P2–P7 task can cite a decision instead of a research note.

## Read first

- [07 §3–§6](../../../../.research/07-aeneas-for-typescript.md)
- [08 §5 D-4…D-8](../../../../.research/08-review.md)
- [11-smt-z3](../../../../.research/11-smt-z3.md)
- [ARCHITECTURE §6 claim levels](../../../ARCHITECTURE.md)

## Deliverables

- six ADR files + `index.yaml` entries + a CCR row

## Instructions

1. ADR-EL-012 (ownership) lists the realm assumptions verbatim (they become report text).
2. ADR-EL-015 (claim levels) defines the five claim levels exactly as in ARCHITECTURE §6.
3. ADR-EL-017 (rename): status line `Proposed — conditional on H-3`.

## Acceptance criteria

- [ ] registries, links and CCR checks exit 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't edit PRD.md to match ADR-EL-017. That's H-3 / T-P7-04.

## Out of scope

- The PRD amendment

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
